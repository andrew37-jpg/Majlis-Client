// The checkout accepts a family and given name, and an eleven-digit Russian number.
export const hasRecipientName = (name: string) =>
  name.trim().split(/\s+/).length >= 2;
export const phoneDigits = (phone: string) => phone.replace(/\D/g, "");
export const hasRecipientPhone = (phone: string) =>
  /^7\d{10}$/.test(phoneDigits(phone));
