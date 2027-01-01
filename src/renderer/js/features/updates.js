// App version and updates, shown in the About tab of the settings

import { i18n } from '../i18n.js';

// The icon of each state of the updates in the About tab
const STATE_ICONS = {
  none: 'fa-circle-check',
  checking: 'fa-rotate fa-spin',
  downloading: 'fa-circle-down',
  ready: 'fa-circle-down',
  error: 'fa-circle-exclamation',
};

export class UpdatesFeature {
  // The open note is saved before the app closes for the installer
  async installUpdate() {
    await this.saveBeforeQuit();
    await window.electronAPI.updates.install();
  }

  async setupUpdates() {
    this.appVersionLabel = document.getElementById('appVersionLabel');
    this.updateStatusText = document.getElementById('updateStatusText');
    this.updateStatusHint = document.getElementById('updateStatusHint');
    this.updateActionBtn = document.getElementById('updateActionBtn');
    const api = window.electronAPI;
    if (!api?.updates) return;

    const { version } = await api.appInfo();
    this.appVersion = version;
    this.updateState = await api.updates.state();
    this.renderUpdateState();

    api.updates.onStatus((state) => {
      // Tell the user once when an update has been downloaded
      if (state.status === 'ready' && this.updateState?.status !== 'ready') {
        this.showNotification(i18n.t('updates.readyToast'), 'info', {
          notice: {
            icon: 'fa-download',
            tone: 'var(--accent-color)',
            sub: `Capnote ${state.version}`,
            action: {
              icon: 'fa-rotate',
              label: i18n.t('updates.restartShort'),
              run: () => this.installUpdate(),
            },
          },
        });
      }
      this.updateState = state;
      this.renderUpdateState();
    });

    this.updateActionBtn?.addEventListener('click', async () => {
      if (this.updateState?.status === 'ready') {
        await this.installUpdate();
        return;
      }
      this.updateState = await api.updates.check();
      this.renderUpdateState();
    });
  }

  // Also called when the language changes
  renderUpdateState() {
    if (this.appVersionLabel && this.appVersion) {
      this.appVersionLabel.textContent = i18n.t('about.version', { version: this.appVersion });
      document.getElementById('aboutNews').href =
        `https://github.com/Enesuygurs/capnote/releases/tag/v${this.appVersion}`;
    }
    if (!this.updateStatusText || !this.updateActionBtn || !this.updateState) return;
    const { status, version } = this.updateState;
    this.updateStatusText.textContent = i18n.t(`updates.${status}`, { version });
    this.updateStatusHint.textContent = i18n.t(
      `updates.hint.${['unsupported', 'ready', 'error'].includes(status) ? status : 'auto'}`
    );
    const box = document.getElementById('aboutUpdate');
    box.dataset.status = status;
    box.querySelector('i').className = `fas ${STATE_ICONS[status] || 'fa-rotate'}`;
    const ready = status === 'ready';
    this.updateActionBtn.classList.toggle('hidden', status === 'unsupported');
    this.updateActionBtn.disabled = status === 'checking' || status === 'downloading';
    this.updateActionBtn.textContent = i18n.t(ready ? 'updates.restartShort' : 'updates.check');
  }
}
