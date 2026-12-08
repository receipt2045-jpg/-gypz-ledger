-- 집밥 플래너 쿠팡 검색어 고치기 (2026-12-08, 할 일판 t166 「검색어 고쳐줘」)
-- 짧은 검색어('감자 600g', '활전복 4미')로 찾으니 선물세트·특대·한우 1++·밀키트·반찬 같은 엉뚱한 상품이 잡혔다.
-- 마트 상품 이름처럼(호주산·오뚜기·하림·정육·찜용…) 바꾼다. 검색어 낱말은 상품 이름에 다 들어 있어야 고르므로(coupangPick.ts)
-- 이 말들이 곧 거르는 조건이 된다. 용량(size_token·pack_amount)과 앱 예상값(INGREDIENTS.est)은 그대로 둔다.
-- 바꾼 재료는 받아 둔 상품을 비우고 checked_at도 비워서 매시간 받기에서 맨 먼저 다시 찾게 한다
-- (그동안은 앱이 예상값으로 보여 준다). 바꾸기 전 표는 가계부\빌드도구\recipe_prices_backup_2026-12-08.json.

with fix(ingredient, keyword) as (values
  ('abalone',       '완도 활전복 4미'),            -- 전복 선물세트
  ('hairtail',      '냉동 손질갈치 400g'),         -- 은갈치 특대
  ('beefSoup',      '호주산 소고기 국거리 300g'),  -- 한우 1++ 국거리
  ('beefMince',     '호주산 다짐육 300g'),         -- 한우 1++ 다짐육
  ('beefBulgogi',   '호주산 불고기 500g'),         -- 국내산 등심 불고기 2개 33,500원
  ('mungSprout',    '녹두 숙주나물 300g'),         -- 차돌숙주볶음 밀키트
  ('beanSprout',    '국산콩 콩나물 300g'),         -- 매콤콩나물무침 반찬
  ('potato',        '수미감자 600g'),              -- 스테비아 햇감자
  ('carrot',        '세척 당근 300g'),             -- 당근 2kg 상자
  ('cabbage',       '국내산 알배추 800g'),         -- 고랭지 알배추 21,900원
  ('cabbageHead',   '제주 양배추 1.5kg'),          -- 적양배추
  ('chickenBreast', '하림 닭가슴살 500g'),         -- 3kg·5kg 대용량
  ('chickenThigh',  '닭다리살 정육 600g'),         -- 닭다리살 소금구이
  ('duck',          '생오리 슬라이스 400g'),       -- 오리훈제 119,250원
  ('glassNoodle',   '오뚜기 옛날 당면 300g'),      -- 분모자
  ('nuts',          '베이킹 아몬드 슬라이스 100g'),-- 견과류 11종 모음
  ('pancakeMix',    '오뚜기 부침가루 500g'),       -- 부침가루+튀김가루 세트
  ('porkRib',       '돼지갈비 찜용 1kg'),          -- 양념 돼지갈비
  ('salmon',        '노르웨이 생연어 250g'),       -- 연어회 소스 세트
  ('samchi',        '국산 순살 삼치 400g'),        -- 시즈닝 삼치 스테이크
  ('shiitake',      '국내산 생표고버섯 200g')      -- 건표고 소포장 모음
)
update public.recipe_prices p
   set keyword = fix.keyword,
       product_name = null, price = null, unit_price = null, product_url = null, is_rocket = null,
       checked_at = null
  from fix
 where p.ingredient = fix.ingredient;
