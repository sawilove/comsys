import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase, type Channel } from '../api';
import { playNotificationSound } from '../util/notify';

type Participant = { userId: string; sharing: boolean };
type Signal = {
  from: string;
  to: string;
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
};
type Peer = {
  connection: RTCPeerConnection;
  videoSender?: RTCRtpSender;
  ice: RTCIceCandidateInit[];
  signals: Promise<void>;
};
type RemoteMedia = { audio?: MediaStream; video?: MediaStream; state?: RTCPeerConnectionState };
type Invite = { room: Channel; userId: string; id: string };

function iceServers(): RTCIceServer[] {
  const configured = import.meta.env.VITE_CALL_ICE_SERVERS?.trim();
  return configured ? JSON.parse(configured) as RTCIceServer[] : [{ urls: 'stun:stun.l.google.com:19302' }];
}

class Calls {
  readonly available = !!supabase && typeof RTCPeerConnection !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  readonly canShare = !!navigator.mediaDevices?.getDisplayMedia;
  room = $state<Channel | null>(null);
  status = $state<'connecting' | 'connected' | null>(null);
  error = $state('');
  invite = $state<Invite | null>(null);
  muted = $state(false);
  sharing = $state(false);
  capturing = $state(false);
  localScreen = $state<MediaStream | null>(null);
  participants = $state<Record<string, Participant>>({});
  remote = $state<Record<string, RemoteMedia>>({});

  private sessionId = '';
  private userId = '';
  private generation = 0;
  private microphone?: MediaStream;
  private topic?: RealtimeChannel;
  private peers = new Map<string, Peer>();
  private inviteTopics = new Map<string, RealtimeChannel>();
  private inviteTimer?: ReturnType<typeof setTimeout>;
  private ringTimer?: ReturnType<typeof setTimeout>;
  private ringing?: { topic: RealtimeChannel; id: string };

  watchInvites(rooms: Channel[], me: string | null) {
    if (!supabase || !this.available || !me) return;
    const client = supabase.sb;
    const roomIds = new Set(rooms.map((room) => room.id));
    for (const [id, topic] of this.inviteTopics) {
      if (roomIds.has(id)) continue;
      if (this.invite?.room.id === id) this.dismiss();
      this.inviteTopics.delete(id);
      void client.removeChannel(topic);
    }
    for (const room of rooms) {
      if (this.inviteTopics.has(room.id)) continue;
      const topic = client.channel('huddle-ring:' + room.id, { config: { private: true, broadcast: { ack: true } } });
      this.inviteTopics.set(room.id, topic);
      topic.on('broadcast', { event: 'ring' }, ({ payload }) => {
        if (payload.userId === me || this.room || typeof payload.id !== 'string' || typeof payload.userId !== 'string') return;
        this.dismiss();
        this.invite = { room, userId: payload.userId, id: payload.id };
        void playNotificationSound();
        this.inviteTimer = setTimeout(() => this.dismiss(), 30_000);
      }).on('broadcast', { event: 'cancel' }, ({ payload }) => {
        if (this.invite?.id === payload.id) this.dismiss();
      }).on('broadcast', { event: 'decline' }, ({ payload }) => {
        if (this.ringing?.topic === topic && this.ringing.id === payload.id && !Object.keys(this.participants).length) {
          this.fail('Собеседник отклонил звонок.');
        }
      }).subscribe();
    }
  }

  stopWatchingInvites() {
    this.dismiss();
    for (const topic of this.inviteTopics.values()) void supabase?.sb.removeChannel(topic);
    this.inviteTopics.clear();
  }

  dismiss() {
    clearTimeout(this.inviteTimer);
    this.invite = null;
  }

  decline() {
    const invite = this.invite;
    this.dismiss();
    if (invite) void this.inviteTopics.get(invite.room.id)?.send({ type: 'broadcast', event: 'decline', payload: { id: invite.id } });
  }

  async join(room: Channel, userId: string, ring = false) {
    if (!supabase || !this.available || this.room?.id === room.id) return;
    this.leave();
    this.dismiss();
    const client = supabase.sb;
    const generation = this.generation;
    this.room = room;
    this.status = 'connecting';
    this.userId = userId;
    this.sessionId = crypto.randomUUID();
    try {
      const microphone = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (generation !== this.generation) {
        microphone.getTracks().forEach((track) => track.stop());
        return;
      }
      this.microphone = microphone;
      const topic = client.channel('huddle-call:' + room.id, {
        config: { private: true, broadcast: { ack: true }, presence: { key: this.sessionId } },
      });
      this.topic = topic;
      topic.on('presence', { event: 'sync' }, () => this.syncPeers(topic))
        .on('broadcast', { event: 'signal' }, ({ payload }) => this.receiveSignal(topic, payload as Signal))
        .subscribe(async (status) => {
          if (this.topic !== topic) return;
          if (status !== 'SUBSCRIBED') {
            this.fail('Не удалось подключиться к голосовому каналу.');
            return;
          }
          if (await this.publishPresence() !== 'ok') {
            if (this.topic === topic) this.fail('Не удалось войти в голосовой канал.');
            return;
          }
          if (this.topic !== topic) return;
          this.status = 'connected';
          if (ring) {
            const inviteTopic = this.inviteTopics.get(room.id);
            if (inviteTopic) {
              const id = this.sessionId;
              this.ringing = { topic: inviteTopic, id };
              this.ringTimer = setTimeout(() => {
                if (this.topic === topic && !Object.keys(this.participants).length) this.fail('Собеседник не ответил.');
              }, 30_000);
              const result = await inviteTopic.send({ type: 'broadcast', event: 'ring', payload: { id, userId } });
              if (this.topic === topic && result !== 'ok') this.error = 'Приглашение не доставлено. Собеседник может присоединиться из чата.';
            }
          }
        });
    } catch (error) {
      if (generation === this.generation) this.fail(error instanceof Error && error.name === 'NotAllowedError'
        ? 'Разреши доступ к микрофону для звонка.' : 'Не удалось включить микрофон.');
    }
  }

  private publishPresence() {
    return this.topic?.track({ userId: this.userId, sharing: this.sharing });
  }

  private syncPeers(topic: RealtimeChannel) {
    if (this.topic !== topic) return;
    const participants: Record<string, Participant> = {};
    for (const [id, entries] of Object.entries(topic.presenceState<Participant>())) {
      const person = entries.at(-1);
      if (id !== this.sessionId && person && person.userId !== this.userId) participants[id] = person;
    }
    this.participants = participants;
    if (Object.keys(participants).length) clearTimeout(this.ringTimer);
    for (const id of this.peers.keys()) {
      if (Object.hasOwn(participants, id)) continue;
      this.peers.get(id)?.connection.close();
      this.peers.delete(id);
      delete this.remote[id];
    }
    for (const id of Object.keys(participants)) {
      if (this.sessionId >= id || this.peers.has(id)) continue;
      try {
        const peer = this.createPeer(topic, id);
        const connection = peer.connection;
        connection.addTransceiver(this.microphone!.getAudioTracks()[0], { direction: 'sendrecv' });
        peer.videoSender = connection.addTransceiver(this.localScreen?.getVideoTracks()[0] ?? 'video', { direction: 'sendrecv' }).sender;
        this.enqueue(peer, async () => {
          await connection.setLocalDescription(await connection.createOffer());
          await this.signal(topic, id, { description: connection.localDescription!.toJSON() });
        });
      } catch {
        this.error = 'Не удалось настроить медиасоединение.';
      }
    }
  }

  private createPeer(topic: RealtimeChannel, id: string): Peer {
    const connection = new RTCPeerConnection({ iceServers: iceServers() });
    const peer: Peer = { connection, ice: [], signals: Promise.resolve() };
    this.peers.set(id, peer);
    connection.onicecandidate = ({ candidate }) => {
      if (candidate) void this.signal(topic, id, { candidate: candidate.toJSON() }).catch(() => {
        if (this.topic === topic) this.error = 'Не удалось передать параметры подключения.';
      });
    };
    connection.onconnectionstatechange = () => {
      if (this.peers.get(id) !== peer) return;
      this.remote[id] = { ...this.remote[id], state: connection.connectionState };
    };
    connection.ontrack = ({ track }) => {
      if (this.peers.get(id) !== peer || (track.kind !== 'audio' && track.kind !== 'video')) return;
      this.remote[id] = { ...this.remote[id], [track.kind]: new MediaStream([track]) };
    };
    return peer;
  }

  private async signal(topic: RealtimeChannel, id: string, fields: Pick<Signal, 'description' | 'candidate'>) {
    if (this.topic !== topic) return;
    const result = await topic.send({ type: 'broadcast', event: 'signal', payload: { from: this.sessionId, to: id, ...fields } });
    if (result !== 'ok' && this.topic === topic) throw new Error('Signal delivery failed');
  }

  private enqueue(peer: Peer, action: () => Promise<void>) {
    peer.signals = peer.signals.then(async () => {
      if (peer.connection.signalingState !== 'closed') await action();
    }).catch(() => {
      if (peer.connection.signalingState !== 'closed') this.error = 'Не удалось подключиться к участнику.';
    });
  }

  private receiveSignal(topic: RealtimeChannel, signal: Signal) {
    if (this.topic !== topic || !signal || signal.to !== this.sessionId || typeof signal.from !== 'string'
      || !/^[a-f\d-]{36}$/i.test(signal.from) || signal.from === this.sessionId) return;
    const { from, candidate, description } = signal;
    let peer = this.peers.get(from);
    if (!peer) {
      if (from > this.sessionId) return;
      try {
        peer = this.createPeer(topic, from);
      } catch {
        this.error = 'Не удалось настроить медиасоединение.';
        return;
      }
    }
    const current = peer;
    const connection = current.connection;
    this.enqueue(current, async () => {
      if (description) {
        const expected = from < this.sessionId ? 'offer' : 'answer';
        if (description.type !== expected) return;
        await connection.setRemoteDescription(description);
        if (description.type === 'offer') {
          const audio = connection.getTransceivers().find((t) => t.receiver.track.kind === 'audio');
          const video = connection.getTransceivers().find((t) => t.receiver.track.kind === 'video');
          if (!audio || !video || !this.microphone) return;
          audio.direction = 'sendrecv';
          video.direction = 'sendrecv';
          current.videoSender = video.sender;
          await audio.sender.replaceTrack(this.microphone.getAudioTracks()[0]);
          await video.sender.replaceTrack(this.localScreen?.getVideoTracks()[0] ?? null);
          await connection.setLocalDescription(await connection.createAnswer());
          await this.signal(topic, from, { description: connection.localDescription!.toJSON() });
        }
        for (const item of current.ice.splice(0)) await connection.addIceCandidate(item);
      } else if (candidate) {
        if (connection.remoteDescription) await connection.addIceCandidate(candidate);
        else if (current.ice.length < 64) current.ice.push(candidate);
      }
    });
  }

  toggleMute() {
    if (!this.microphone) return;
    this.muted = !this.muted;
    for (const track of this.microphone.getAudioTracks()) track.enabled = !this.muted;
  }

  async shareScreen() {
    if (!this.canShare || this.capturing || this.status !== 'connected') return;
    if (this.sharing) { await this.stopScreen(); return; }
    this.capturing = true;
    const generation = this.generation;
    try {
      const video: MediaTrackConstraints & { resizeMode: 'none' } = { resizeMode: 'none' };
      const screen = await navigator.mediaDevices.getDisplayMedia({ video, audio: false });
      const track = screen.getVideoTracks()[0];
      const maxFrameRate = track?.getCapabilities?.().frameRate?.max;
      if (maxFrameRate && Number.isFinite(maxFrameRate) && generation === this.generation) {
        await track.applyConstraints({ ...video, frameRate: { ideal: maxFrameRate } }).catch(() => {});
      }
      if (generation !== this.generation || track?.readyState !== 'live') {
        screen.getTracks().forEach((item) => item.stop());
        return;
      }
      track.contentHint = 'detail';
      track.addEventListener('ended', () => { if (this.localScreen === screen) void this.stopScreen(); }, { once: true });
      this.localScreen = screen;
      this.sharing = true;
      await Promise.all([...this.peers.values()].map((peer) => peer.videoSender?.replaceTrack(track)));
      if (generation === this.generation && this.localScreen === screen && await this.publishPresence() !== 'ok') {
        throw new Error('Screen presence delivery failed');
      }
    } catch (error) {
      if (generation !== this.generation) return;
      if (this.sharing) await this.stopScreen();
      if (error instanceof Error && error.name === 'NotAllowedError') return;
      this.error = 'Не удалось начать демонстрацию экрана.';
    } finally {
      if (generation === this.generation) this.capturing = false;
    }
  }

  private async stopScreen() {
    this.localScreen?.getTracks().forEach((track) => track.stop());
    this.localScreen = null;
    this.sharing = false;
    await Promise.allSettled([...this.peers.values()].map((peer) => peer.videoSender?.replaceTrack(null)));
    void this.publishPresence();
  }

  private fail(message: string) {
    this.leave();
    this.error = message;
  }

  leave() {
    this.generation++;
    clearTimeout(this.ringTimer);
    const topic = this.topic;
    this.topic = undefined;
    if (topic && supabase) void supabase.sb.removeChannel(topic);
    if (this.ringing) {
      const { topic, id } = this.ringing;
      void topic.send({ type: 'broadcast', event: 'cancel', payload: { id } });
      this.ringing = undefined;
    }
    for (const stream of [this.microphone, this.localScreen]) stream?.getTracks().forEach((track) => track.stop());
    for (const peer of this.peers.values()) peer.connection.close();
    this.peers.clear();
    this.microphone = undefined;
    this.localScreen = null;
    this.room = null;
    this.status = null;
    this.muted = false;
    this.sharing = false;
    this.capturing = false;
    this.participants = {};
    this.remote = {};
    this.error = '';
  }
}

export const calls = new Calls();
