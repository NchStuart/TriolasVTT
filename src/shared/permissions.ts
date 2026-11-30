import { Ownership, OwnershipLevel, Role, VttDocument } from './protocol';

export function levelFor(doc: VttDocument, userId: string, role: Role): OwnershipLevel {
  if (role === 'gm') return Ownership.OWNER;
  return doc.ownership.users[userId] ?? doc.ownership.default;
}

/**
 * Versão do documento que este usuário pode ver (ou null se nenhuma).
 * O servidor chama isto ANTES de enviar qualquer dado: o que não passa
 * por aqui não pode chegar ao PC do jogador.
 */
export function redactFor(doc: VttDocument, userId: string, role: Role): VttDocument | null {
  if (role === 'gm') return doc;
  const level = levelFor(doc, userId, role);
  if (level < Ownership.LIMITED) return null;
  const own = doc.ownership.users[userId];
  return {
    ...doc,
    secret: {},
    ownership: { default: doc.ownership.default, users: own === undefined ? {} : { [userId]: own } },
  };
}
