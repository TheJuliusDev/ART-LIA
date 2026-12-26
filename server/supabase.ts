import crypto from 'crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Server-side Supabase client. The service-role key must never be exposed to the
// browser; only the VITE_* anon key is bundled into the frontend.
const SUPABASE_URL = String(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '',
)
  .trim()
  .replace(/\/+$/, '');
const SUPABASE_SERVICE_ROLE_KEY = String(
  process.env.SUPABASE_SERVICE_ROLE_KEY || '',
).trim();

const SUPABASE_ANON_KEY = String(
  process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '',
).trim();

export const isSupabaseServerConfigured = Boolean(
  SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY,
);

export const supabaseAdmin: SupabaseClient | null = isSupabaseServerConfigured
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

// Public (anon) client used only on the server for Supabase Auth password
// sign-in. The anon key is already public in the frontend bundle; the
// service-role key is never used for user sign-in.
export const isSupabaseAuthConfigured = Boolean(
  SUPABASE_URL && SUPABASE_ANON_KEY && SUPABASE_SERVICE_ROLE_KEY,
);

export const supabaseAuth: SupabaseClient | null = isSupabaseAuthConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    })
  : null;

export const MEDIA_BUCKET = process.env.SUPABASE_MEDIA_BUCKET || 'artelia-media';

// Use Supabase for persistent writes only when explicitly requested or when
// running inside a Vercel Function. Local `npm run dev` keeps using the JSON
// file so development stays offline and fast.
export const USE_SUPABASE_BACKEND =
  isSupabaseServerConfigured &&
  (process.env.ARTELIA_STORAGE === 'supabase' ||
    Boolean(process.env.VERCEL));

// Supabase Auth is used for real credentials whenever the production Supabase
// backend is active. Local `npm run dev` keeps the offline password flow so the
// app can run without network access or touching the live Auth project.
export const USE_SUPABASE_AUTH = isSupabaseAuthConfigured && USE_SUPABASE_BACKEND;

export function getSupabasePublicUrl(path: string): string {
  if (!supabaseAdmin) return '';
  return supabaseAdmin.storage.from(MEDIA_BUCKET).getPublicUrl(path).data
    .publicUrl;
}

export async function uploadToSupabaseStorage(
  buffer: Buffer,
  ext: string,
  mimeType: string,
): Promise<string | null> {
  if (!supabaseAdmin) return null;
  const objectPath = `uploads/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabaseAdmin.storage
    .from(MEDIA_BUCKET)
    .upload(objectPath, buffer, {
      contentType: mimeType,
      cacheControl: '31536000',
      upsert: false,
    });
  if (error) {
    console.error('[artelia] Supabase Storage upload failed:', error.message);
    return null;
  }
  return getSupabasePublicUrl(objectPath);
}

export interface SignedUpload {
  bucket: string;
  path: string;
  token: string;
  publicUrl: string;
}

// Lets the browser upload large files straight to Supabase Storage, bypassing
// the Vercel Function 4.5 MB request-body limit.
export async function createSignedUploadUrl(
  ext: string,
): Promise<SignedUpload | null> {
  if (!supabaseAdmin) return null;
  const objectPath = `uploads/${crypto.randomUUID()}.${ext}`;
  const { data, error } = await supabaseAdmin.storage
    .from(MEDIA_BUCKET)
    .createSignedUploadUrl(objectPath);
  if (error || !data) {
    console.error(
      '[artelia] Supabase signed upload URL failed:',
      error?.message || 'unknown error',
    );
    return null;
  }
  return {
    bucket: MEDIA_BUCKET,
    path: data.path,
    token: data.token,
    publicUrl: getSupabasePublicUrl(objectPath),
  };
}
