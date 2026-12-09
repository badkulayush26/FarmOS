'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createSupabaseActionClient } from '@/lib/supabase-server';

/*
  Kept apart from lib/actions.ts because this one redirects, and a redirect
  throws — mixing it into the ActionResult helpers there would swallow it.
*/
export async function signOutAction() {
  const supabase = await createSupabaseActionClient();
  await supabase.auth.signOut();
  revalidatePath('/', 'layout');
  redirect('/auth');
}
