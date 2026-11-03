/** Shared, encrypted contacts document ('contacts') used by Coms › Cellular. */
import { SEC_OFFICIAL } from './security';

export interface ContactNumber { label: string; number: string }
export interface Contact { id: string; name: string; numbers: ContactNumber[]; notes: string; updatedAt: number; updatedBy: string }
export interface ContactsDoc { version: 1; marking: string; phone: { name: string; number: string } | null; contacts: Contact[] }
export const EMPTY_CONTACTS: ContactsDoc = { version: 1, marking: SEC_OFFICIAL, phone: null, contacts: [] };

const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
/** Phone numbers: digits, +, spaces, -, (, ), #, * only. */
export const cleanNumber = (s: string) => s.replace(/[^0-9+#*\s()-]/g, '').trim().slice(0, 32);

export function sanitiseContacts(v: unknown): ContactsDoc {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<ContactsDoc>;
  const contacts = Array.isArray(o.contacts) ? o.contacts.filter((c) => c && typeof c.id === 'string').slice(0, 2000).map((c) => ({
    id: c.id.slice(0, 64), name: str(c.name, 80),
    numbers: Array.isArray(c.numbers) ? c.numbers.slice(0, 8).map((n) => ({ label: str(n?.label, 20), number: cleanNumber(str(n?.number, 40)) })).filter((n) => n.number) : [],
    notes: str(c.notes, 4000), updatedAt: Number(c.updatedAt) || 0, updatedBy: str(c.updatedBy, 20),
  })) : [];
  const phone = o.phone && typeof o.phone === 'object' ? { name: str(o.phone.name, 60), number: cleanNumber(str(o.phone.number, 40)) } : null;
  return { version: 1, marking: SEC_OFFICIAL, phone, contacts };
}
