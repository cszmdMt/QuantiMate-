/** A felhasználó HELYI dátuma `YYYY-MM-DD` formában (a `toISOString` UTC-t adna). */
export function todayLocalIso(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
