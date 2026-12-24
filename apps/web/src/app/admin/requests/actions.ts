'use server';

import {
  adminChange, NotAllowedError, NothingSentError, SignedOutError,
} from '@/lib/admin-api';

interface Contact { phone: string; email: string }

function explain(error: unknown): string {
  if (error instanceof SignedOutError) return 'Your session has ended. Please sign in again.';
  if (error instanceof NotAllowedError) return 'This account may not see the details.';
  if (error instanceof NothingSentError) return 'The service did not answer. Please try again.';
  return 'The service did not answer. The reveal may have been recorded. Please try again.';
}

/** Gets the full details of one request. The API records who asked. Never log the answer. */
export async function reveal(id: string): Promise<{ contact?: Contact; message?: string }> {
  try {
    const { contact } = await adminChange<{ contact: Contact | null }>(
      'mutation ($id: ID!) { contact: revealContact(id: $id) { phone email } }', { id },
    );
    return contact ? { contact } : { message: 'This request no longer exists.' };
  } catch (error) {
    console.error('Revealing failed:', (error as Error).message);
    return { message: explain(error) };
  }
}
