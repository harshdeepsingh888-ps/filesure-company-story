/** 112460000 -> "₹11.25 crore" */
export function formatInr(rupees: number): string {
  const size = Math.abs(rupees);
  const sign = rupees < 0 ? "-" : "";
  const show = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  if (size >= 1e7) return `${sign}₹${show(size / 1e7)} crore`;
  if (size >= 1e5) return `${sign}₹${show(size / 1e5)} lakh`;
  return `${sign}₹${show(size)}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2019-06-30" -> "30 Jun 2019" */
export function formatDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}
