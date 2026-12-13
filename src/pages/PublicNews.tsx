import SiteFooter from '../components/SiteFooter'
import ShareNav from '../components/ShareNav'
import { useParams } from 'react-router-dom'
import AssetPreview from '../components/AssetPreview'
import NewsArchive from '../components/NewsArchive'
import PostDetail from './PostDetail'

/**
 * 로그인 없이 보는 '오늘의 경제' (2026-10-06).
 * 카톡 톡방 글 끝 링크(moabuli.com/news)로 들어오는 자리라 가입을 요구하지 않는다.
 * 맨 아래에서 모아불리 가계부로 이어 준다.
 */
export default function PublicNews() {
  const { id } = useParams()
  return (
    <div className="min-h-screen bg-bg break-keep">
      {/* 자료 나눔과 같은 위 메뉴 (2026-11-30) */}
      <ShareNav active="오늘의 경제" />
      <div className="mx-auto w-full max-w-app px-5 pb-16 pt-6 lg:max-w-[760px]">
        {id ? <PostDetail publicView /> : <NewsList />}
        <StartCta />
        <SiteFooter news />
      </div>
    </div>
  )
}

function NewsList() {
  return (
    <div className="animate-fade-up space-y-3">
      <header className="px-1 pb-1">
        <h1 className="text-[24px] font-extrabold text-ink">오늘의 경제</h1>
        <p className="mt-1 text-[14px] text-sub">매일 경제 뉴스와 증시를 정리해요</p>
      </header>
      <NewsArchive basePath="/news" />
    </div>
  )
}

function StartCta() {
  return (
    <div className="mt-6 rounded-card border-[1.5px] border-brand bg-white p-5">
      <p className="text-[12px] font-bold text-brand">모아불리 가계부</p>
      <p className="mt-1 text-[17px] font-bold leading-snug text-ink">
        부부가 함께 쓰는 가계부, 모아불리
      </p>
      <p className="mt-1.5 text-[13.5px] leading-relaxed text-sub">
        이번 달 우리집이 얼마 모았는지 확인해요.
      </p>
      <AssetPreview />
      <a
        href="#/"
        className="mt-4 flex w-full items-center justify-center rounded-btn bg-brand py-3.5 text-[15px] font-bold text-white"
      >
        모아불리 시작하기
      </a>
    </div>
  )
}
