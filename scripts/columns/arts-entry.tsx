import { renderToStaticMarkup } from 'react-dom/server'
import { CuteArt, type ArtKind } from '../../src/components/CuteArt'
const kinds: ArtKind[] = ['calendar','basket','bowl','tooth','hearts','cup','chart','bag','baby','piggy','coin','key','house','bottle','robot','paper','money','building','news','star']
const out: Record<string, string> = {}
for (const k of kinds) out[k] = renderToStaticMarkup(<CuteArt kind={k} />)
console.log(JSON.stringify(out))
