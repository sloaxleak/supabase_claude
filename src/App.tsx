export default function App() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-emerald-100 bg-emerald-50">
        <div className="mx-auto max-w-5xl px-6 py-8">
          <h1 className="text-3xl font-semibold text-emerald-950">LocalPulse</h1>
          <p className="mt-2">Los reportes comunitarios no son confirmaciones oficiales de interrupciones.</p>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">
        <section aria-labelledby="monitor-title" className="rounded-3xl border border-slate-200 bg-white p-6">
          <h2 id="monitor-title" className="text-xl font-semibold">Monitor comunitario de servicios</h2>
          <p className="mt-2">Los reportes aún no están disponibles.</p>
          <p className="mt-4 text-sm text-slate-700">
            LocalPulse no es un sistema de emergencias. En caso de peligro inmediato, comunícate con los servicios de emergencia.
          </p>
        </section>
      </main>
    </div>
  )
}
