import { useState } from 'react'
import { FileSearch } from 'lucide-react'
import PuzzleGame, { PuzzleMessage } from './PuzzleGame'
import GamePicker from '../GamePicker'

type Field = 'Survey' | 'Owner' | 'Area' | 'District'
type RecordData = { id: string; values: Record<Field, string> }
const documents = { deed: 'Title deed', map: 'Survey map', filing: 'Submitted filing' }
type DocumentType = keyof typeof documents
const documentTypes = Object.keys(documents) as DocumentType[]
const fields: Field[] = ['Survey', 'Owner', 'Area', 'District']
const districts = ['Holly Ridge', 'Pine Valley', 'Snowfield', 'North Point']
const owners = ['Ivy Frost', 'Robin Reed', 'Noel Birch', 'Wren Winter']
const alternates: Record<Field, string> = { Survey: '99/C', Owner: 'Avery Snow', Area: '3.15 ha', District: 'East Glacier' }

export function buildCase(day: number, title: string) {
  const records: RecordData[] = Array.from({ length: 3 }, (_, index) => ({
    id: ['A', 'B', 'C'][index],
    values: {
      Survey: `${30 + ((day + index * 7) % 62)}/${['A', 'B', 'C'][index]}`,
      Owner: owners[(day + index) % owners.length],
      Area: `${(0.85 + (((day + index * 11) % 21) / 10)).toFixed(2)} ha`,
      District: districts[(day + index * 3) % districts.length],
    },
  }))
  const suspect = records[(day * 7 + Math.floor(day / 3)) % records.length].id
  const mismatch = [fields[day % 4], fields[(day + 1 + day % 3) % 4]]
  const revised = records.find((record) => record.id !== suspect)!
  const revisedArea = `${(parseFloat(revised.values.Area) + 0.12).toFixed(2)} ha`
  const filing = records.map((record) => {
    const values = { ...record.values }
    if (record.id === suspect) mismatch.forEach((field) => { values[field] = alternates[field] })
    if (record.id === revised.id) values.Area = revisedArea
    return { id: record.id, values }
  })
  return {
    id: String(day), title, records, filing, suspect, mismatch, revised: revised.id, revisedArea,
    hint: `Skip the area of Parcel ${revised.id}: the signed correction approves it. Then check Owner and Survey with the title deed, and Area and District with the survey map.`,
  }
}

function readSource(level: ReturnType<typeof buildCase>, type: DocumentType) {
  const rows = type === 'filing' ? level.filing : level.records
  return rows.map(({ id, values }) => {
    const included = type === 'deed' ? ['Owner', 'Survey'] as const : type === 'map' ? ['Area', 'District'] as const : fields
    return { id, entries: included.map((field) => [field, values[field]]) }
  })
}

function CaseBoard({ level, onSolved, solved }: {
  level: ReturnType<typeof buildCase>; onSolved: () => void; solved: boolean
}) {
  const [parcel, setParcel] = useState('')
  const [evidence, setEvidence] = useState<Field[]>([])
  const [message, setMessage] = useState('')
  const [document, setDocument] = useState<DocumentType>('deed')
  function checkCase() {
    if (parcel !== level.suspect) setMessage(`Parcel ${parcel} is not the one with two mistakes. Compare the papers again.`)
    else if (level.mismatch.every((field) => evidence.includes(field))) onSolved()
    else setMessage(`Parcel ${parcel} is right! But the two details you chose are not both wrong. Check them again.`)
  }

  return <>
    <div className="detective-tabs puzzle-levels" aria-label="Case documents">
      {documentTypes.map((type) => (
        <button type="button" key={type} className="puzzle-button" aria-pressed={document === type} onClick={() => setDocument(type)}>
          {documents[type]}
        </button>
      ))}
    </div>
    <div className="detective-documents">
      {documentTypes.map((type) => (
        <section className="detective-paper" key={type} data-visible={document === type}>
          <h3><FileSearch size={18} /> {documents[type]}</h3>
          {readSource(level, type).map(({ id, entries }) => (
            <dl key={id}>
              <div className="detective-parcel">Parcel {id}</div>
              {entries.map(([field, value]) => <div key={field}><dt>{field}</dt><dd>{value}</dd></div>)}
            </dl>
          ))}
        </section>
      ))}
    </div>
    <p className="detective-note"><strong>Signed correction</strong> · The area of Parcel {level.revised} was officially changed to {level.revisedArea}. This change is not a mistake.</p>
    <div className="puzzle-panel">
      <h3>Your answer: which parcel is wrong, and which 2 details?</h3>
      <div className="puzzle-controls">
        <div className="puzzle-field">
          <GamePicker label="Parcel" value={parcel} disabled={solved}
            choices={[{ value: '', label: 'Choose a parcel' }, ...level.records.map(({ id }) => ({ value: id, label: `Parcel ${id}` }))]}
            onChange={(value) => { setParcel(value); setMessage('') }}
          />
        </div>
        <div className="puzzle-levels" aria-label="Choose the two wrong details">
          {fields.map((field) => (
            <button type="button" key={field} className="puzzle-button" disabled={solved || (evidence.length === 2 && !evidence.includes(field))}
              aria-pressed={evidence.includes(field)} onClick={() => {
                setEvidence((previous) => previous.includes(field) ? previous.filter((item) => item !== field) : [...previous, field])
                setMessage('')
              }}
            >{field}</button>
          ))}
        </div>
        <button type="button" className="puzzle-button puzzle-primary" disabled={solved || !parcel || evidence.length !== 2} onClick={checkCase}>
          Check my answer
        </button>
      </div>
    </div>
    <PuzzleMessage>{solved ? `Correct! In Parcel ${level.suspect}, the ${level.mismatch.join(' and the ').toLowerCase()} did not match the original papers.` : message}</PuzzleMessage>
  </>
}

const example = (
  <div className="puzzle-example">
    <h3>Example</h3>
    <p>The signed correction says the area of Parcel A was changed to 1.52 ha.</p>
    <ul>
      <li><b>Parcel A, Area:</b> map 1.40 ha, filing 1.52 ha. <em data-ok>Approved, skip it</em></li>
      <li><b>Parcel C, Owner:</b> deed Robin Reed, filing Sam Stone. <em>Mistake 1</em></li>
      <li><b>Parcel C, District:</b> map Snowfield, filing Ice Bay. <em>Mistake 2</em></li>
    </ul>
    <p><b>Answer:</b> Parcel C, with Owner and District.</p>
  </div>
)

export default function TitleDetective() {
  const [levels] = useState(() => {
    const now = new Date()
    const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000)
    return ['Today’s case', 'Yesterday’s case', 'Earlier case'].map((title, index) => buildCase(day - index, title))
  })
  return <PuzzleGame slug="title-detective" levels={levels}
    rules={[
      'The title deed and the survey map are always correct. The submitted filing has 2 mistakes, both in the same parcel.',
      'Read the signed correction first. The area it names was officially changed, so it is not a mistake.',
      'Check Owner and Survey in the filing with the title deed.',
      'Check Area and District in the filing with the survey map.',
      'Choose the wrong parcel and its 2 wrong details, then press Check my answer. You can try as many times as you like.',
    ]}
    example={example}
    render={(level, onSolved, solved) => <CaseBoard level={level} onSolved={onSolved} solved={solved} />}
  />
}
