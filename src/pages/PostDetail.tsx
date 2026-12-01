import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Card from '../components/Card'
import PostArticle, { OtherPosts } from '../components/PostArticle'
import { fetchPost, type Post } from '../lib/posts'
import { newsViewSlug, recordShareView } from '../lib/shareViews'

/**
 * '오늘의 경제' 글 전체.
 * 앱 안(정보 탭 → 자세히 보기)과 로그인 없는 공개 화면(/news, 카톡 링크) 둘 다 이걸 쓴다.
 * 2026-12-01 어피티식 읽는 화면으로 다시 — 그리는 건 PostArticle.
 */
export default function PostDetail({ publicView = false }: { publicView?: boolean }) {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [post, setPost] = useState<Post | null | undefined>(undefined)

  useEffect(() => {
    let live = true
    fetchPost(id)
      .then((p) => live && setPost(p))
      .catch(() => live && setPost(null))
    return () => {
      live = false
    }
  }, [id])

  useEffect(() => {
    window.scrollTo?.(0, 0)
  }, [id])

  // 글을 연 기기를 한 번씩 센다 (2026-12-01) — 숫자는 텔레그램 "조회"로 본다
  const postId = post?.id
  useEffect(() => {
    if (postId) recordShareView(newsViewSlug(postId))
  }, [postId])

  const base = publicView ? '/news' : '/info'
  // 지난 글 목록에서 들어왔으면 그 목록으로, 링크로 바로 들어왔으면 첫 화면으로
  const back = () => ((window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate(base))
  const backLabel = publicView ? '오늘의 경제' : '돈 공부'

  return (
    <div className="animate-fade-up lg:mx-auto lg:max-w-[760px]">
      {post === undefined && (
        <div className="flex justify-center py-16">
          <div className="h-7 w-7 animate-spin rounded-full border-[3px] border-line border-t-brand" />
        </div>
      )}

      {post === null && (
        <Card>
          <p className="text-[14px] text-sub">글을 찾을 수 없어요. 지워졌을 수 있어요.</p>
          <button onClick={back} className="mt-3 text-[14px] font-bold text-brand">
            {backLabel}로 돌아가기
          </button>
        </Card>
      )}

      {post && (
        <>
          <PostArticle post={post} backLabel={backLabel} onBack={back} />
          <OtherPosts currentId={post.id} base={base} />
        </>
      )}
    </div>
  )
}
