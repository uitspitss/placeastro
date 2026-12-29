/** D1 の current_timestamp と同じ形式にする */
export function currentTimestamp(): string {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}
