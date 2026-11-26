import { useEffect, useMemo, useRef, useState } from 'react'
import { ChatText, Download, FileText, MagnifyingGlass, Trash, UploadSimple, X } from '@phosphor-icons/react'
import { loadLang, saveLang, t, type Lang } from './i18n'

type QA = { id: string; question: string; answer: string; score: number; date: string }
const DOC_KEY = 'docchat-doc-v1'
const QA_KEY = 'docchat-qa-v1'

const SAMPLE_EN = `Getting started with the community garden

The community garden opens every Saturday from 8 in the morning until noon. Volunteers water the beds, weed the paths and harvest vegetables for the neighbourhood kitchen.

Membership costs are listed on the notice board at the garden gate. New members receive a small starter kit with seeds, gloves and a watering can.

The garden has three zones. The herb zone grows basil, mint and rosemary. The vegetable zone grows tomatoes, carrots and lettuce. The flower zone grows sunflowers and marigolds that attract bees.

Watering happens early in the morning to reduce evaporation. The compost area is behind the tool shed. Please do not put cooked food in the compost.

Monthly meetings take place on the first Sunday of each month at 10 in the morning. Members discuss planting plans, shared tools and the harvest rota.`
const SAMPLE_AR = `البدء مع حديقة المجتمع

تفتح حديقة المجتمع كل يوم سبت من الساعة 8 صباحا حتى الظهر. يقوم المتطوعون بسقي الأحواض وإزالة الأعشاب وحصاد الخضروات لمطبخ الحي.

تُعرض تكاليف العضوية على لوحة الإعلانات عند بوابة الحديقة. يحصل الأعضاء الجدد على عدة بداية صغيرة فيها بذور وقفازات وعلبة سقي.

تتكون الحديقة من ثلاث مناطق. منطقة الأعشاب تزرع الريحان والنعناع وإكليل الجبل. منطقة الخضروات تزرع الطماطم والجزر والخس. منطقة الزهور تزرع عباد الشمس والقطيفة التي تجذب النحل.

يتم السقي في الصباح الباكر لتقليل التبخر. منطقة السماد خلف مخزن الأدوات. يرجى عدم وضع طعام مطبوخ في السماد.

تعقد الاجتماعات الشهرية في أول أحد من كل شهر الساعة 10 صباحا. يناقش الأعضاء خطط الزراعة والأدوات المشتركة وجدول الحصاد.`

function loadDoc(): string {
  try { return localStorage.getItem(DOC_KEY) || '' } catch { return '' }
}
function loadQA(): QA[] {
  try {
    const raw = localStorage.getItem(QA_KEY)
    return raw ? (JSON.parse(raw) as QA[]) : []
  } catch { return [] }
}
function tokenize(s: string): string[] {
  return s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 2)
}

export default function App() {
  const [lang, setLang] = useState<Lang>(loadLang)
  const tr = (k: string) => t(lang, k)
  const [doc, setDoc] = useState(loadDoc)
  const [paste, setPaste] = useState('')
  const [question, setQuestion] = useState('')
  const [search, setSearch] = useState('')
  const [history, setHistory] = useState<QA[]>(loadQA)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [legal, setLegal] = useState<'privacy' | 'terms' | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    saveLang(lang)
  }, [lang])
  useEffect(() => { try { localStorage.setItem(DOC_KEY, doc) } catch { /* ignore */ } }, [doc])
  useEffect(() => { try { localStorage.setItem(QA_KEY, JSON.stringify(history)) } catch { /* ignore */ } }, [history])

  const passages = useMemo(() => doc.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean), [doc])
  const wordCount = useMemo(() => (doc.trim() ? doc.trim().split(/\s+/).length : 0), [doc])
  const searchHits = useMemo(() => {
    if (!search.trim()) return passages
    const q = search.trim().toLowerCase()
    return passages.filter((p) => p.toLowerCase().includes(q))
  }, [passages, search])

  function loadSample() {
    setDoc(lang === 'ar' ? SAMPLE_AR : SAMPLE_EN)
    setNotice(tr('sampleNote'))
    setError('')
  }
  function applyPaste() {
    if (!paste.trim()) { setError(tr('errorEmptyDoc')); return }
    setDoc(paste.trim())
    setPaste('')
    setError('')
    setNotice(tr('saved'))
  }
  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!/\.txt$|\.md$/i.test(file.name)) {
      setError(tr('errorFileType'))
      e.target.value = ''
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setDoc(String(reader.result || ''))
      setError('')
      setNotice(tr('saved'))
    }
    reader.readAsText(file)
    e.target.value = ''
  }
  function ask() {
    if (!doc.trim()) { setError(tr('errorEmptyDoc')); return }
    if (!question.trim()) { setError(tr('errorEmptyQuestion')); return }
    const words = tokenize(question)
    const scored = passages.map((p) => {
      const pt = new Set(tokenize(p))
      const hits = words.filter((w) => pt.has(w)).length
      return { p, score: words.length ? Math.round((hits / words.length) * 100) : 0 }
    }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score)
    const top = scored.slice(0, 3)
    const answer = top.length === 0
      ? tr('noMatch')
      : top.map((x, i) => `${i + 1}. ${x.p} (${tr('relevance')}: ${x.score}%)`).join('\n\n')
    const item: QA = {
      id: `${Date.now()}`,
      question: question.trim(),
      answer,
      score: top.length ? top[0].score : 0,
      date: new Date().toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB'),
    }
    setHistory((h) => [item, ...h])
    setQuestion('')
    setError('')
  }
  function downloadQA(item: QA) {
    const blob = new Blob([`${tr('question')}: ${item.question}\n\n${tr('answer')}:\n${item.answer}`], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'docchat-answer.txt'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:px-4 focus:py-2 focus:text-sm">{tr('skipToContent')}</a>
      <header className="bg-[#181818] text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#B45309]"><ChatText size={20} weight="bold" /></span>
            <div>
              <p className="text-base font-semibold leading-6">{tr('appName')}</p>
              <p className="text-xs font-medium leading-4 text-neutral-400">{tr('appTagline')}</p>
            </div>
          </div>
          <div className="flex items-center gap-2" role="group" aria-label={tr('language')}>
            <button type="button" onClick={() => setLang('en')} aria-pressed={lang === 'en'} className={`rounded-lg px-3 py-2 text-sm font-semibold duration-300 ${lang === 'en' ? 'bg-white text-[#181818]' : 'bg-[#272727] text-white'}`}>English</button>
            <button type="button" onClick={() => setLang('ar')} aria-pressed={lang === 'ar'} className={`rounded-lg px-3 py-2 text-sm font-semibold duration-300 ${lang === 'ar' ? 'bg-white text-[#181818]' : 'bg-[#272727] text-white'}`}>العربية</button>
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <section className="max-w-2xl">
          <span className="inline-block rounded-full bg-[#FFFBEB] px-3 py-1 text-xs font-semibold text-[#B45309]">{tr('demoLabel')}</span>
          <h1 className="mt-4 text-4xl font-semibold leading-10 sm:text-5xl sm:leading-none">{tr('appName')}</h1>
          <p className="mt-4 max-w-[680px] text-base font-medium leading-6 text-neutral-600">{tr('demoNote')}</p>
          <p className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium leading-5 text-amber-900">{tr('errorFileType')}</p>
        </section>

        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-6" aria-label={tr('documentText')}>
            <h2 className="text-xl font-semibold leading-7">{tr('docStats')}</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => fileRef.current?.click()} className="flex items-center gap-2 rounded-xl bg-[#B45309] px-3 py-2 text-sm font-semibold text-white duration-300"><UploadSimple size={16} /> {tr('upload')}</button>
              <input ref={fileRef} type="file" accept=".txt,.md" onChange={onFile} className="hidden" aria-label={tr('fileLabel')} />
              <button type="button" onClick={loadSample} className="rounded-xl border border-neutral-300 px-3 py-2 text-sm font-semibold">{tr('loadSample')}</button>
              {doc && <button type="button" onClick={() => { setDoc(''); setHistory([]) }} className="flex items-center gap-1 rounded-xl border border-neutral-300 px-3 py-2 text-sm font-semibold text-red-700"><Trash size={16} /> {tr('clearDoc')}</button>}
            </div>
            <div className="mt-4">
              <label htmlFor="dc-paste" className="text-sm font-medium">{tr('pasteLabel')}</label>
              <textarea id="dc-paste" value={paste} onChange={(e) => setPaste(e.target.value)} rows={4} placeholder={tr('pastePlaceholder')} className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-base" />
              <button type="button" onClick={applyPaste} className="mt-2 rounded-xl bg-[#181818] px-3 py-2 text-sm font-semibold text-white">{tr('save')}</button>
            </div>
            {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
            {notice && <p className="mt-2 text-sm font-medium text-green-700">{notice}</p>}
            {doc ? (
              <>
                <p className="mt-4 text-sm text-neutral-500">{wordCount} {tr('wordCount')} · {passages.length} {tr('passages')}</p>
                <div className="relative mt-2">
                  <MagnifyingGlass size={18} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                  <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tr('searchPlaceholder')} aria-label={tr('searchDoc')} className="w-full rounded-xl border border-neutral-300 bg-white py-2 pe-3 ps-10 text-base" />
                </div>
                <div className="mt-4 max-h-80 space-y-3 overflow-y-auto">
                  {searchHits.length === 0 ? (
                    <p className="rounded-xl bg-neutral-50 p-4 text-sm text-neutral-500">{tr('noMatch')}</p>
                  ) : searchHits.map((p, i) => (
                    <p key={i} className="rounded-xl bg-neutral-50 p-4 text-sm leading-5 text-neutral-700">{p}</p>
                  ))}
                </div>
              </>
            ) : (
              <div className="mt-4 rounded-xl bg-neutral-50 p-8 text-center">
                <FileText size={32} className="mx-auto text-neutral-400" />
                <p className="mt-4 text-base font-medium text-neutral-600">{tr('emptyDoc')}</p>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-6" aria-label={tr('chatHistory')}>
            <h2 className="text-xl font-semibold leading-7">{tr('yourQuestion')}</h2>
            <div className="mt-4 flex gap-2">
              <input value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') ask() }} placeholder={tr('askPlaceholder')} aria-label={tr('askPlaceholder')} className="min-w-0 flex-1 rounded-xl border border-neutral-300 px-3 py-2 text-base" />
              <button type="button" onClick={ask} className="shrink-0 rounded-xl bg-[#B45309] px-3 py-2 text-base font-semibold text-white duration-300">{tr('ask')}</button>
            </div>
            {history.length > 0 && (
              <button type="button" onClick={() => setHistory([])} className="mt-3 text-sm font-medium text-red-700 underline">{tr('clearHistory')}</button>
            )}
            {history.length === 0 ? (
              <div className="mt-4 rounded-xl bg-neutral-50 p-8 text-center">
                <ChatText size={32} className="mx-auto text-neutral-400" />
                <p className="mt-4 text-base font-medium text-neutral-600">{tr('emptyChat')}</p>
              </div>
            ) : (
              <ul className="mt-4 space-y-4">
                {history.map((item) => (
                  <li key={item.id} className="rounded-xl border border-neutral-200 p-4">
                    <p className="text-base font-semibold leading-6">{item.question}</p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-5 text-neutral-700">{item.answer}</p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-neutral-500">{item.date}{item.score > 0 ? ` · ${tr('relevance')}: ${item.score}%` : ''}</span>
                      <button type="button" onClick={() => downloadQA(item)} className="flex items-center gap-1 rounded-lg border border-neutral-300 px-3 py-2 text-xs font-semibold"><Download size={14} /> {tr('downloadAnswer')}</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>

      <footer className="border-t border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 sm:px-6">
          <p className="text-xs text-neutral-500">{tr('footerNote')}</p>
          <div className="flex gap-4">
            <button type="button" onClick={() => setLegal('privacy')} className="text-sm font-medium text-neutral-600 underline">{tr('privacy')}</button>
            <button type="button" onClick={() => setLegal('terms')} className="text-sm font-medium text-neutral-600 underline">{tr('terms')}</button>
          </div>
        </div>
      </footer>

      {legal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">{tr(legal)}</h2>
              <button type="button" onClick={() => setLegal(null)} aria-label={tr('close')} className="rounded-lg p-2 hover:bg-neutral-100"><X size={18} /></button>
            </div>
            <p className="mt-4 text-base leading-6 text-neutral-600">{tr(legal === 'privacy' ? 'privacyText' : 'termsText')}</p>
          </div>
        </div>
      )}
    </div>
  )
}
