export type Period = 'dawn' | 'day' | 'evening' | 'night';

export const kolkataHour = (d = new Date()) =>
  Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' }).format(d)) % 24;
export const periodOf = (h: number): Period => (h >= 5 && h < 8 ? 'dawn' : h >= 8 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'evening' : 'night');
