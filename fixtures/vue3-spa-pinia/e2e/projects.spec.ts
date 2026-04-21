import { test, expect } from '@playwright/test'

test.describe('프로젝트 관리', () => {
  test('새 프로젝트 만들기', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: '일반 사용자로 로그인 (데모)' }).click()
    await page.goto('/projects')
    await page.getByRole('link', { name: '새 프로젝트' }).first().click()
    await page.getByLabel('프로젝트 이름').fill('테스트 프로젝트')
    await page.getByLabel('설명').fill('E2E로 생성')
    await page.getByRole('button', { name: '만들기' }).click()
    await expect(page).toHaveURL(/\/projects\/p-\d+/)
  })

  test('프로젝트 검색하기', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: '일반 사용자로 로그인 (데모)' }).click()
    await page.goto('/projects')
    await page.getByPlaceholder('프로젝트 이름으로 검색').fill('알파')
    await expect(page.getByText('알파 리뉴얼')).toBeVisible()
  })

  test('프로젝트 상세 탭 전환', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: '일반 사용자로 로그인 (데모)' }).click()
    await page.goto('/projects/p-alpha')
    await page.getByRole('tab', { name: '멤버' }).click()
    await expect(page.getByText(/멤버/)).toBeVisible()
  })
})

test.describe('관리자 기능', () => {
  test('프로젝트 삭제하기', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: '관리자로 로그인 (데모)' }).click()
    await page.goto('/projects/p-gamma')
    await page.getByRole('button', { name: '삭제' }).click()
    await page.getByRole('button', { name: '삭제' }).nth(1).click() // 확인 대화상자
    await expect(page).toHaveURL(/\/projects$/)
  })

  test('사용자 역할 변경하기', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: '관리자로 로그인 (데모)' }).click()
    await page.goto('/users')
    await page.getByRole('button', { name: '역할 변경' }).first().click()
  })
})

test.describe('설정', () => {
  test('표시 이름 바꾸기', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: '일반 사용자로 로그인 (데모)' }).click()
    await page.goto('/settings')
    await page.getByLabel('표시 이름').fill('새로운 이름')
    await page.getByRole('button', { name: '저장' }).click()
    await expect(page.getByText('저장되었습니다')).toBeVisible()
  })
})
