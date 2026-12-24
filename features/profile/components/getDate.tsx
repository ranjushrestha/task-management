type DateItem = {
  dateString: string; // e.g., "2026-12-24"
  dayName: string; // e.g., "Thu"
  dayNumber: number; // e.g., 24
  isToday: boolean;
  dateObj: Date;
};

export function getCalendarRange(weekStartsOn: 0 | 1 = 0): DateItem[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // 1. Start date: 7 days before today
  const startDate = new Date(today);
  startDate.setDate(today.getDate() - 7);

  // 2. End date: End of the current week
  // weekStartsOn = 0 (Sunday start -> week ends Saturday)
  // weekStartsOn = 1 (Monday start -> week ends Sunday)
  const currentDayOfWeek = today.getDay(); // 0 (Sun) to 6 (Sat)
  const daysUntilEndOfWeek =
    weekStartsOn === 0
      ? 6 - currentDayOfWeek
      : currentDayOfWeek === 0
        ? 0
        : 7 - currentDayOfWeek;

  const endDate = new Date(today);
  endDate.setDate(today.getDate() + daysUntilEndOfWeek);

  // 3. Generate all dates between startDate and endDate
  const dates: DateItem[] = [];
  const cursor = new Date(startDate);

  while (cursor <= endDate) {
    // Format YYYY-MM-DD in local time (avoids UTC timezone shift bugs)
    const year = cursor.getFullYear();
    const month = String(cursor.getMonth() + 1).padStart(2, "0");
    const day = String(cursor.getDate()).padStart(2, "0");

    dates.push({
      dateString: `${year}-${month}-${day}`,
      dayName: cursor.toLocaleDateString("en-US", { weekday: "short" }),
      dayNumber: cursor.getDate(),
      isToday: cursor.getTime() === today.getTime(),
      dateObj: new Date(cursor),
    });

    cursor.setDate(cursor.getDate() + 1);
  }

  return dates;
}
