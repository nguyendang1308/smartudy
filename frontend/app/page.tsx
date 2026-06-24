export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="font-display text-4xl font-bold">Smartudy</h1>
      <p className="text-lg text-gray-600">Học TOEIC bằng AI</p>
      <p className="text-sm text-gray-400">
        Scaffold đang chạy — giao diện sẽ được bổ sung sau.
      </p>
      <a
        href="/api/health"
        className="text-sm text-blue-600 underline"
      >
        /api/health
      </a>
    </main>
  );
}
