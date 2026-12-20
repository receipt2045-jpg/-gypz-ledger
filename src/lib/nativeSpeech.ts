/**
 * 앱 웹뷰엔 웹 음성 인식(Web Speech API)이 없다 (2026-10-31).
 * 폰 음성 인식 플러그인을 웹 것과 같은 모양으로 감싸서, 소비 기록 화면은 그대로 쓴다.
 */
import { Capacitor } from '@capacitor/core'
import { SpeechRecognition } from '@capacitor-community/speech-recognition'

export interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onend: (() => void) | null
  /** error: 웹 음성 인식과 같은 이름 — 'not-allowed'(마이크 막힘)·'network'·'no-speech' 등 */
  onerror: ((ev?: { error?: string }) => void) | null
  start: () => void
  stop: () => void
}

// 플러그인(안드로이드)이 "말이 없었음 / 못 알아들음"을 reject 메시지로 알려 준다.
// 사용자가 아무 말도 안 한 경우라 오류로 띄우지 않고 조용히 끝낸다.
const QUIET_ENDINGS = /no speech input|no match/i

// 아이폰은 말이 끝나도 스스로 멈추지 않는다(안드로이드는 멈춘다). 그래서 듣는 중간 결과를 받다가
// 잠깐 조용하면 우리가 멈춘다 (2026-12-20).
/** 말하다가 이만큼 조용하면 끝난 걸로 본다 */
export const IOS_SILENCE_MS = 1800
/** 시작하고 이만큼 아무 말이 없으면 조용히 끝낸다 */
export const IOS_NO_SPEECH_MS = 8000

export class NativeSpeech implements SpeechRecognitionLike {
  lang = 'ko-KR'
  continuous = false
  interimResults = false
  onresult: SpeechRecognitionLike['onresult'] = null
  onend: SpeechRecognitionLike['onend'] = null
  onerror: SpeechRecognitionLike['onerror'] = null

  start() {
    void this.run()
  }

  stop() {
    if (this.finishIos) this.finishIos()
    else SpeechRecognition.stop().catch((e) => console.warn('음성 인식 중지 실패', e))
  }

  /** 아이폰에서 듣는 중일 때만 있다 — 부르면 멈추고 지금까지 들은 말을 넘긴다 */
  private finishIos: (() => void) | null = null

  private async runIos() {
    let heard = ''
    let timer: ReturnType<typeof setTimeout> | undefined
    let listener: { remove: () => Promise<void> } | undefined
    try {
      const perm = await SpeechRecognition.requestPermissions()
      if (perm.speechRecognition !== 'granted') {
        this.onerror?.({ error: 'not-allowed' })
        return
      }
      await new Promise<void>((resolve, reject) => {
        this.finishIos = resolve
        const wait = (ms: number) => {
          clearTimeout(timer)
          timer = setTimeout(resolve, ms)
        }
        SpeechRecognition.addListener('partialResults', ({ matches }) => {
          const t = matches?.[0]?.trim()
          if (!t) return
          heard = t
          wait(IOS_SILENCE_MS)
        })
          .then((l) => {
            listener = l
            return SpeechRecognition.start({
              language: this.lang,
              maxResults: 1,
              partialResults: true,
              popup: false,
            })
          })
          .then(() => wait(IOS_NO_SPEECH_MS), reject)
      })
      if (heard) this.onresult?.({ results: [[{ transcript: heard }]] })
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      console.warn('음성 인식 실패', e)
      this.onerror?.({ error: /denied|permission/i.test(msg) ? 'not-allowed' : 'failed' })
    } finally {
      clearTimeout(timer)
      this.finishIos = null
      listener?.remove().catch(() => {})
      SpeechRecognition.stop().catch((e) => console.warn('음성 인식 중지 실패', e))
      this.onend?.()
    }
  }

  private async run() {
    if (Capacitor.getPlatform() === 'ios') return this.runIos()
    try {
      const perm = await SpeechRecognition.requestPermissions()
      if (perm.speechRecognition !== 'granted') {
        this.onerror?.({ error: 'not-allowed' })
        return
      }
      const { matches } = await SpeechRecognition.start({
        language: this.lang,
        maxResults: 1,
        partialResults: false,
        popup: false,
      })
      const transcript = matches?.[0]?.trim()
      if (transcript) this.onresult?.({ results: [[{ transcript }]] })
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (!QUIET_ENDINGS.test(msg)) {
        console.warn('음성 인식 실패', e)
        this.onerror?.({ error: 'failed' })
      }
    } finally {
      this.onend?.()
    }
  }
}
