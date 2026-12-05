/** Match the server's optional phone validation and database length limit. */
export function isValidAgentPhoneNumber(value: string | null | undefined): boolean {
  const phone = (value ?? '').trim();
  if (!phone) return true;
  const digits = phone.replace(/[^0-9]/g, '').length;
  return phone.length <= 20 && /^\+?[0-9 ()-]+$/.test(phone) && digits >= 7 && digits <= 15;
}
