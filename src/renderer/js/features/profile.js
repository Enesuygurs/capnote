// The user's profile: a name and a round photo, shown at the top left of the window instead of the
// app's mark. Without a photo the first letter of the name stands in a colored circle. On the first
// start (no name yet) a welcome dialog asks for them; the settings change them later.

import { i18n } from '../i18n.js';

// The photo is kept small: a square this many pixels wide, cut from the middle of the picture
const AVATAR_SIZE = 192;

export class ProfileFeature {
  profileName() {
    return String(this.settings?.profileName || '').trim();
  }

  // The first letter of a name, in capitals (Turkish "i" becomes "İ")
  profileInitial(name = this.profileName()) {
    const first = [...String(name).trim()][0] || '?';
    return first.toLocaleUpperCase(this.getLocale?.() || undefined);
  }

  // Fill a round avatar element: the photo, or the name's first letter
  fillAvatar(el, name, photo) {
    if (!el) return;
    el.replaceChildren();
    el.classList.toggle('has-photo', !!photo);
    if (photo) {
      const img = document.createElement('img');
      img.src = photo;
      img.alt = '';
      el.appendChild(img);
    } else if (String(name || '').trim()) {
      el.textContent = this.profileInitial(name);
    } else {
      // No name yet: a person
      el.innerHTML = '<i class="fas fa-user"></i>';
    }
  }

  // The sidebar's top left and the settings' preview follow the profile
  renderProfile() {
    const name = this.profileName();
    const photo = this.settings?.profileAvatar || null;
    this.fillAvatar(document.getElementById('sidebarAvatar'), name, photo);
    const label = document.getElementById('sidebarUserName');
    if (label) label.textContent = name || 'Capnote';
    this.fillAvatar(document.getElementById('settingsAvatar'), name, photo);
    const input = document.getElementById('profileNameInput');
    if (input && document.activeElement !== input) input.value = name;
    document.getElementById('removeAvatarBtn')?.classList.toggle('hidden', !photo);
  }

  // A picture file as a small square photo (data URL), cut from its middle
  async avatarFromFile(file) {
    if (!file || !file.type.startsWith('image/')) return null;
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = url;
      });
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      if (!side) return null;
      const canvas = document.createElement('canvas');
      canvas.width = AVATAR_SIZE;
      canvas.height = AVATAR_SIZE;
      canvas
        .getContext('2d')
        .drawImage(
          img,
          (img.naturalWidth - side) / 2,
          (img.naturalHeight - side) / 2,
          side,
          side,
          0,
          0,
          AVATAR_SIZE,
          AVATAR_SIZE
        );
      return canvas.toDataURL('image/jpeg', 0.9);
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // Ask for a picture; resolves with the photo, or null when none was chosen or it could not be read
  pickAvatar() {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/png, image/jpeg, image/webp, image/gif, image/bmp';
      input.addEventListener('change', async () => {
        const file = input.files?.[0];
        if (!file) return resolve(null);
        const photo = await this.avatarFromFile(file);
        if (!photo) this.showNotification(i18n.t('profile.photoFailed'), 'error');
        resolve(photo);
      });
      input.click();
    });
  }

  // ============ The welcome dialog (first start) ============

  showOnboarding() {
    const modal = document.getElementById('onboardingModal');
    if (!modal) return;
    const nameInput = document.getElementById('onboardingName');
    const avatar = document.getElementById('onboardingAvatar');
    const startBtn = document.getElementById('onboardingStart');
    const removeBtn = document.getElementById('onboardingRemovePhoto');
    let photo = null;
    const render = () => {
      this.fillAvatar(avatar, nameInput.value, photo);
      startBtn.disabled = !nameInput.value.trim();
      removeBtn.classList.toggle('hidden', !photo);
    };
    const choose = async () => {
      const picked = await this.pickAvatar();
      if (picked) {
        photo = picked;
        render();
      }
    };
    nameInput.value = '';
    nameInput.addEventListener('input', render);
    avatar.addEventListener('click', choose);
    document.getElementById('onboardingPhoto').addEventListener('click', choose);
    removeBtn.addEventListener('click', () => {
      photo = null;
      render();
    });
    const finish = () => {
      const name = nameInput.value.trim();
      if (!name) {
        nameInput.focus();
        return;
      }
      this.settings.profileAvatar = photo;
      this.setSetting('profileName', name);
      this.renderProfile();
      this.hideModal(modal);
    };
    startBtn.addEventListener('click', finish);
    nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        finish();
      }
    });
    // It is not closed without a name: Escape and a click beside it do nothing
    modal.cancel = () => nameInput.focus();
    render();
    this.showModal(modal);
    setTimeout(() => nameInput.focus(), 50);
  }

  // On a start with no name set yet
  maybeShowOnboarding() {
    if (!this.profileName()) this.showOnboarding();
  }

  // ============ Settings ============

  setupProfile() {
    const input = document.getElementById('profileNameInput');
    // The name changes as it is typed; left empty, the last name comes back
    input?.addEventListener('input', () => {
      const name = input.value.trim();
      if (!name) return;
      this.setSetting('profileName', name);
      this.renderProfile();
    });
    input?.addEventListener('blur', () => {
      if (!input.value.trim()) input.value = this.profileName();
    });
    const choose = async () => {
      const photo = await this.pickAvatar();
      if (!photo) return;
      this.setSetting('profileAvatar', photo);
      this.renderProfile();
    };
    document.getElementById('chooseAvatarBtn')?.addEventListener('click', choose);
    document.getElementById('settingsAvatar')?.addEventListener('click', choose);
    document.getElementById('removeAvatarBtn')?.addEventListener('click', () => {
      this.setSetting('profileAvatar', null);
      this.renderProfile();
    });
    this.renderProfile();
  }
}
