import * as Contacts from "expo-contacts";
import type { ClientSession } from "../api/client-session";
import { resolveMansaPhoneContacts, type MansaPhoneContact } from "../api/profile";
import { getWalletContext } from "../api/wallet";

/** Resolves a bounded, permissioned phone-book subset without persisting the address book. */
export async function findMansaPhoneContacts(session: ClientSession): Promise<MansaPhoneContact[]> {
  const permission = await Contacts.requestPermissionsAsync();
  if (!permission.granted)
    throw new Error("L’accès aux contacts est nécessaire pour cette recherche.");
  const deviceContacts = await Contacts.Contact.getAll({ limit: 500 });
  const phoneGroups = await Promise.all(deviceContacts.map((contact) => contact.getPhones()));
  const phoneNumbers = [
    ...new Set(
      phoneGroups.flatMap((numbers) =>
        numbers.flatMap((phone) => (phone.number === undefined ? [] : [phone.number])),
      ),
    ),
  ].slice(0, 500);
  if (phoneNumbers.length === 0) return [];
  const wallet = await getWalletContext(session);
  return resolveMansaPhoneContacts(session, phoneNumbers, wallet.countryCode);
}
