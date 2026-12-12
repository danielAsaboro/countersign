// The slice of expo-file-system's File API the app uses, in memory. src/live.ts
// keeps the session (countersign-session.json) here between launches.

export const Paths = { document: { uri: 'file:///document' } }

export const files = new Map<string, string>()

export const SESSION = 'file:///document/countersign-session.json'

export class File {
  uri: string
  constructor(...parts: (string | { uri: string })[]) {
    this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/')
  }
  get exists() {
    return files.has(this.uri)
  }
  textSync() {
    return files.get(this.uri) ?? ''
  }
  base64Sync() {
    return files.get(this.uri) ?? ''
  }
  write(text: string) {
    files.set(this.uri, text)
  }
  delete() {
    files.delete(this.uri)
  }
}

// What the app saved for its next launch, or null
export const savedSession = () => (files.has(SESSION) ? JSON.parse(files.get(SESSION)!) : null)
