// The About tab shows the version and, outside the installed app, that updates are not available

export async function run() {
  const a = window.app;
  await new Promise((r) => setTimeout(r, 300));
  const read = () => ({
    version: a.appVersionLabel.textContent,
    status: a.updateStatusText.textContent,
    hint: a.updateStatusHint.textContent,
    buttonHidden: getComputedStyle(a.updateActionBtn).display === 'none',
  });
  const tr = read();
  a.languageSelect.value = 'en';
  a.languageSelect.dispatchEvent(new Event('change'));
  await new Promise((r) => setTimeout(r, 200));
  return { tr, en: read() };
}

export const expected = {
  tr: {
    version: /^Sürüm \d+\.\d+\.\d+$/,
    status: 'Otomatik güncelleme bu kopyada kapalı',
    hint: "Güncellemeler Windows ve Linux'ta yüklü uygulamada otomatik kurulur",
    buttonHidden: true,
  },
  en: {
    version: /^Version \d+\.\d+\.\d+$/,
    status: 'Automatic updates are off in this copy',
    hint: 'Updates are installed automatically in the installed app on Windows and Linux',
    buttonHidden: true,
  },
};
