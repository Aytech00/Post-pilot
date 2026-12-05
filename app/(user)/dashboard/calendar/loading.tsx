/** @format */

export default function CalendarLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true">
      <div>
        <div className="h-7 w-40 bg-gray-200" />
        <div className="h-4 w-80 max-w-full bg-gray-100 mt-3" />
      </div>
      <div className="bg-white border border-gray-200 p-4 h-16" />
      <div className="bg-white border border-gray-200 h-[360px]" />
    </div>
  );
}
