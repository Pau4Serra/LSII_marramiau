// Data ISO (AAAA-MM-DD) en format curt per als gràfics, p. ex. "Dec 3"
export const formatChartDate = (isoDate: string) => {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};
