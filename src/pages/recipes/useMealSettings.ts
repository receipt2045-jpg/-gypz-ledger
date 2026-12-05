import { useEffect, useState } from 'react'
import { DEFAULT_SETTINGS, type MealSettings } from '../../lib/mealPlan'
import {
  fetchHouseSettings,
  loadLocalSettings,
  pushHouseSettings,
  saveLocalSettings,
  useMealLedger,
} from '../../lib/mealLedger'

/**
 * 우리집 식비 기준 — 이 폰에 저장하고, 로그인한 집이면 households.meal_plan에도 (배우자 폰과 같게).
 * 식단 달력(/meals)과 레시피(/recipes)가 같이 쓴다 (2026-12-06 결영: 두 집밥을 하나로).
 */
export function useMealSettings() {
  const ledger = useMealLedger()
  const [settings, setSettingsState] = useState<MealSettings>(
    () => loadLocalSettings() ?? DEFAULT_SETTINGS,
  )
  /** 기준을 한 번이라도 정했나 */
  const [hasSettings, setHasSettings] = useState(() => loadLocalSettings() !== null)
  /** 집(배우자 폰)과 같이 쓰나 — households.meal_plan 칸이 있을 때 */
  const [shared, setShared] = useState(false)

  // 로그인한 집이면 집에 저장된 기준을 먼저
  const hid = ledger.link?.householdId
  useEffect(() => {
    if (!hid) return
    let live = true
    fetchHouseSettings(hid)
      .then((s) => {
        if (!live || !s) return
        setSettingsState(s)
        saveLocalSettings(s)
        setHasSettings(true)
        setShared(true)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [hid])

  const setSettings = (s: MealSettings) => {
    setSettingsState(s)
    saveLocalSettings(s)
    setHasSettings(true)
    if (hid) void pushHouseSettings(hid, s).then(setShared)
  }

  return { ledger, settings, setSettings, hasSettings, shared }
}
