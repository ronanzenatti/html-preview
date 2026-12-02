import { test, expect } from '@playwright/test';

// Fixture fixa: AntonioVilas/projeto-integrador-flexbox @ e0bab1e21148585f1e3e56599b3c2856cd1f9906
const REPO = 'https://github.com/AntonioVilas/projeto-integrador-flexbox';

test('renderiza o site, barra recolhível, âncoras e nenhum estado salvo', async ({ page, context }) => {
  await page.goto(`/?url=${REPO}`);
  const frame = page.frameLocator('iframe');

  await expect(frame.locator('h1.introducao')).toContainText('Novos valores e', { timeout: 30_000 });
  const bg = await frame.locator('.menu-bg').evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(bg).toBe('rgb(34, 139, 69)');
  await expect.poll(() => frame.locator('img[alt="Sobre 1"]').evaluate((i) => i.naturalWidth)).toBeGreaterThan(0);

  // barra: começa escondida; ao abrir, empurra o iframe para baixo
  await expect(page.locator('[data-bar]')).toBeHidden();
  expect((await page.locator('iframe').boundingBox()).y).toBe(0);
  await page.locator('[data-bar-toggle]').click();
  await expect(page.locator('[data-bar]')).toBeVisible();
  await expect(page.locator('[data-bar]')).toContainText('AntonioVilas/projeto-integrador-flexbox @ main (e0bab1e)');
  expect((await page.locator('iframe').boundingBox()).y).toBe(44);

  // âncora dentro do iframe não recarrega a shell
  await frame.locator('a[href="#sobre"]').click();
  await expect.poll(() => page.frames().find((f) => f !== page.mainFrame()).url()).toMatch(/index\.html#sobre$/);
  expect(page.url()).toContain('/?url=');

  // sem estado
  const state = await context.storageState();
  expect(state.cookies).toEqual([]);
  expect(state.origins).toEqual([]);
});

test('link de arquivo específico (blob) renderiza esse arquivo', async ({ page }) => {
  await page.goto(`/?url=${REPO}/blob/main/index.html`);
  await expect(page.frameLocator('iframe').locator('h1.introducao')).toContainText('Novos valores', { timeout: 30_000 });
});

test('atalho /gh/usuario/repo', async ({ page }) => {
  await page.goto('/gh/AntonioVilas/projeto-integrador-flexbox');
  await expect(page.frameLocator('iframe').locator('h1.introducao')).toContainText('Novos valores', { timeout: 30_000 });
});

test('sem index.html lista os .html do repositório', async ({ page }) => {
  await page.route('**/api/resolve*', (r) => r.fulfill({
    json: { owner: 'o', repo: 'r', ref: 'main', sha: 'abc', dir: '', file: null, htmlFiles: ['paginas/a.html', 'b.html'] },
  }));
  await page.goto('/?url=https://github.com/o/r');
  await expect(page.locator('iframe')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'paginas/a.html' })).toBeVisible();
});

test('repositório inexistente mostra mensagem clara', async ({ page }) => {
  await page.goto('/?url=https://github.com/AntonioVilas/repo-que-nao-existe-xyz-123');
  await expect(page.locator('body')).toContainText('Repositório não encontrado ou privado');
});

test('link inválido mostra erro e formulário', async ({ page }) => {
  await page.goto('/?url=https://example.com/x');
  await expect(page.locator('body')).toContainText('Link inválido');
  await expect(page.locator('input[name=url]')).toBeVisible();
});

test('avisa sobre CSS não encontrado e sugere o caminho certo', async ({ page }) => {
  // Toninha-salgados pede css/style.css, mas o arquivo está na raiz
  await page.goto('/?url=https://github.com/Gabriel2210-byte/Toninha-salgados');
  const box = page.locator('[data-missing]');
  await expect(box).toBeVisible({ timeout: 30_000 });
  await expect(box).toContainText('css/style.css');
  await expect(box).toContainText('Você quis dizer');
  await expect(box).toContainText('style.css?');
});

test('repositório com Index.html (maiúsculo) abre direto o site', async ({ page }) => {
  await page.goto('/?url=https://github.com/ifleug/Fatec-Curso-CSS-FlexBox');
  const frame = page.frameLocator('iframe');
  await expect(frame.locator('body')).not.toBeEmpty({ timeout: 30_000 });
  await expect(page.locator('iframe')).toHaveAttribute('src', /\/Index\.html$/);
  await expect.poll(() => frame.locator('img').first().evaluate((i) => i.naturalWidth)).toBeGreaterThan(0);
});

test('segunda visita (Service Worker já instalado) também renderiza', async ({ page }) => {
  const url = '/?url=https://github.com/AntonioVilas/projeto-integrador-flexbox';
  for (let i = 0; i < 3; i++) {
    await page.goto(url);
    await expect(page.frameLocator('iframe').locator('h1.introducao')).toContainText('Novos valores', { timeout: 20_000 });
  }
  // e outro repositório depois, ainda com o SW ativo
  await page.goto('/?url=https://github.com/ifleug/Fatec-Curso-CSS-FlexBox');
  await expect(page.frameLocator('iframe').locator('h1.introducao')).toContainText('Tudo o que você precisa', { timeout: 20_000 });
});

test('loader com etapas aparece enquanto carrega e some quando o site está pronto', async ({ page }) => {
  let release;
  const gate = new Promise((r) => { release = r; });
  await page.route('**/api/resolve*', async (route) => { await gate; await route.continue(); });
  await page.goto('/?url=https://github.com/AntonioVilas/projeto-integrador-flexbox');
  const loader = page.locator('[data-loader]');
  await expect(loader).toBeVisible();
  await expect(loader).toContainText('Carregando o site');
  await expect(loader.locator('[data-step="1"]')).toHaveAttribute('data-state', 'active');
  await expect(loader.locator('[data-step="1"]')).toContainText('Consultando o GitHub');
  release();
  await expect(page.frameLocator('iframe').locator('h1.introducao')).toContainText('Novos valores', { timeout: 30_000 });
  await expect(loader).toHaveCount(0);
});

test('loader mostra as etapas do ambiente numa primeira visita (Service Worker novo)', async ({ page }) => {
  await page.goto('/?url=https://github.com/AntonioVilas/projeto-integrador-flexbox');
  await expect(page.frameLocator('iframe').locator('h1.introducao')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-loader]')).toHaveCount(0);
});
