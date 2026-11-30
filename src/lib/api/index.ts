import { isConfigured } from './config';
import { DemoBackend } from './demo';
import { SupabaseBackend } from './supabase';
import type { Backend } from './types';

export * from './types';
export const supabase = isConfigured ? new SupabaseBackend() : null;
export const api: Backend = supabase ?? new DemoBackend();
