// Markup of the smaller dialogs and the folder context menu.
// Every dialog has the same parts: .modal-header (title + close), .modal-body, .modal-footer.

export const NOTE_DIALOGS = /* HTML */ `
  <!-- Export Modal -->
  <div id="exportModal" class="modal hidden">
    <div class="modal-content">
      <div class="modal-header">
        <div class="modal-title">
          <h3 data-i18n="modals.exportNote">Notu Dışa Aktar</h3>
        </div>
        <button class="modal-close" id="closeExportModal">
          <i class="fas fa-times"></i>
        </button>
      </div>
      <div class="modal-body export-options">
        <button class="export-btn" data-type="txt">
          <i class="fas fa-file-lines"></i>
          <span data-i18n="export.plainText">Düz Metin (.txt)</span>
        </button>
        <button class="export-btn" data-type="html">
          <i class="fas fa-code"></i>
          <span data-i18n="export.html">HTML (.html)</span>
        </button>
        <button class="export-btn" data-type="pdf">
          <i class="fas fa-file-pdf"></i>
          <span data-i18n="export.pdf">PDF (.pdf)</span>
        </button>
        <button class="export-btn" data-type="json">
          <i class="fas fa-file-code"></i>
          <span data-i18n="export.json">JSON (.json)</span>
        </button>
      </div>
    </div>
  </div>

  <!-- Templates to start a new note from -->
  <div id="templateMenu" class="context-menu menu hidden" role="menu">
    <button class="menu-item" data-template="blank" role="menuitem">
      <i class="fas fa-file tone-blue"></i>
      <span data-i18n="noteTemplates.blank">Boş not</span>
    </button>
    <button class="menu-item" data-template="journal" role="menuitem">
      <i></i>
      <span data-i18n="noteTemplates.journal">Günlük</span>
    </button>
    <button class="menu-item" data-template="meeting" role="menuitem">
      <i></i>
      <span data-i18n="noteTemplates.meeting">Toplantı notu</span>
    </button>
    <button class="menu-item" data-template="weekly" role="menuitem">
      <i></i>
      <span data-i18n="noteTemplates.weekly">Haftalık plan</span>
    </button>
    <button class="menu-item" data-template="book" role="menuitem">
      <i></i>
      <span data-i18n="noteTemplates.book">Kitap notu</span>
    </button>
    <!-- The user's own templates (saved from a note), filled when the menu opens -->
    <div class="menu-divider hidden" role="separator" id="userTemplatesDivider"></div>
    <div id="userTemplatesList"></div>
  </div>

  <!-- The day of a reminder: a month calendar -->
  <div
    id="reminderPicker"
    class="context-menu menu date-picker hidden"
    role="dialog"
    data-i18n-aria-label="reminder.pickDate"
    aria-label="Tarih seçin"
  >
    <div class="date-picker-header">
      <span class="date-picker-title"></span>
      <div class="date-picker-nav">
        <button
          type="button"
          class="btn-icon btn-icon-xs"
          data-month="-1"
          data-i18n-title="reminder.prevMonth"
          title="Önceki ay"
        >
          <i class="fas fa-chevron-left"></i>
        </button>
        <button
          type="button"
          class="btn-icon btn-icon-xs"
          data-month="1"
          data-i18n-title="reminder.nextMonth"
          title="Sonraki ay"
        >
          <i class="fas fa-chevron-right"></i>
        </button>
      </div>
    </div>
    <div class="date-picker-weekdays"></div>
    <div class="date-picker-days"></div>
  </div>

  <!-- The time of a reminder: hour and minute columns -->
  <div
    id="reminderTimePicker"
    class="context-menu menu time-picker hidden"
    role="dialog"
    data-i18n-aria-label="reminder.pickTime"
    aria-label="Saat seçin"
  >
    <div class="time-preview">
      <span class="time-preview-value">--:--</span>
    </div>
    <div class="time-presets">
      <button type="button" class="time-preset" data-preset="09:00">09:00</button>
      <button type="button" class="time-preset" data-preset="12:00">12:00</button>
      <button type="button" class="time-preset" data-preset="18:00">18:00</button>
      <button type="button" class="time-preset" data-preset="21:00">21:00</button>
    </div>
    <div class="time-columns">
      <div class="time-column-group">
        <span class="time-column-label" data-i18n="reminder.hour">Saat</span>
        <div class="time-column" data-unit="hour"></div>
      </div>
      <span class="time-separator">:</span>
      <div class="time-column-group">
        <span class="time-column-label" data-i18n="reminder.minute">Dakika</span>
        <div class="time-column" data-unit="minute"></div>
      </div>
    </div>
    <button type="button" class="btn-primary btn-small" data-action="done">
      <span data-i18n="reminder.done">Tamam</span>
    </button>
  </div>

  <!-- Notes suggested while typing "[[" in the editor -->
  <div id="noteLinkMenu" class="context-menu menu note-link-menu hidden" role="listbox"></div>

  <!-- The "/" menu: what can go on a line, typed "/" at its start -->
  <div id="slashMenu" class="context-menu menu slash-menu hidden" role="listbox"></div>
  <div id="noteFileMenu" class="context-menu menu hidden" role="menu">
    <button type="button" class="menu-item" data-action="open">
      <i class="fas fa-up-right-from-square"></i><span data-i18n="noteFiles.open">Aç</span>
    </button>
    <button type="button" class="menu-item" data-action="save">
      <i class="fas fa-download"></i><span data-i18n="noteFiles.saveAs">Farklı kaydet</span>
    </button>
    <div class="menu-divider"></div>
    <button type="button" class="menu-item menu-item-danger" data-action="remove">
      <i class="fas fa-trash"></i><span data-i18n="noteFiles.remove">Kaldır</span>
    </button>
  </div>

  <!-- Link dialog -->
  <div id="linkModal" class="modal hidden">
    <div class="modal-content modal-sm">
      <div class="modal-header">
        <div class="modal-title">
          <h3 data-i18n="modals.link">Bağlantı</h3>
        </div>
        <button class="modal-close" id="closeLinkModal">
          <i class="fas fa-times"></i>
        </button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label for="linkTextInput" data-i18n="modals.linkText">Metin</label>
          <input id="linkTextInput" class="form-input" type="text" />
        </div>
        <div class="form-group">
          <label for="linkUrlInput" data-i18n="modals.linkUrl">Adres</label>
          <input
            id="linkUrlInput"
            class="form-input"
            type="text"
            placeholder="https://"
            spellcheck="false"
          />
        </div>
      </div>
      <div class="modal-footer">
        <button
          id="removeLinkBtn"
          class="btn btn-outline btn-danger hidden"
          data-i18n="buttons.removeLink"
        >
          Bağlantıyı kaldır
        </button>
        <button id="cancelLinkBtn" class="btn btn-secondary" data-i18n="buttons.cancel">
          İptal
        </button>
        <button id="applyLinkBtn" class="btn btn-primary" data-i18n="buttons.save">Kaydet</button>
      </div>
    </div>
  </div>

  <!-- Table modal -->
  <div id="tableModal" class="modal hidden">
    <div class="modal-content">
      <div class="modal-header">
        <div class="modal-title">
          <h3 data-i18n="modals.addTable">Tablo Ekle</h3>
        </div>
        <button class="modal-close" id="closeTableModal">
          <i class="fas fa-times"></i>
        </button>
      </div>
      <div class="modal-body">
        <div class="form-row">
          <div class="form-group">
            <label for="tableRows" data-i18n="modals.tableRows">Satır sayısı</label>
            <input id="tableRows" class="form-input" type="number" min="1" value="2" />
          </div>
          <div class="form-group">
            <label for="tableCols" data-i18n="modals.tableCols">Sütun sayısı</label>
            <input id="tableCols" class="form-input" type="number" min="1" value="2" />
          </div>
        </div>
        <label class="form-check" for="tableHeader">
          <input id="tableHeader" type="checkbox" />
          <span data-i18n="modals.tableHeader">Başlık satırı ekle</span>
        </label>
      </div>
      <div class="modal-footer">
        <button id="cancelTableBtn" class="btn btn-secondary" data-i18n="buttons.cancel">
          İptal
        </button>
        <button id="insertTableConfirmBtn" class="btn btn-primary" data-i18n="buttons.add">
          Ekle
        </button>
      </div>
    </div>
  </div>

  <!-- Note History Modal -->
  <div id="noteHistoryModal" class="modal hidden">
    <div class="modal-content">
      <div class="modal-header">
        <div class="modal-title">
          <h3 data-i18n="modals.noteHistory">Not Geçmişi</h3>
        </div>
        <button class="modal-close" id="closeHistoryModal">
          <i class="fas fa-times"></i>
        </button>
      </div>
      <div class="modal-body history-body" id="historyBody">
        <!-- history entries will be injected here -->
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" id="historyCloseBtn" data-i18n="buttons.close">
          Kapat
        </button>
      </div>
    </div>
  </div>
`;

export const APP_DIALOGS = /* HTML */ `
  <!-- First start: the user's name and photo -->
  <div id="onboardingModal" class="modal hidden" data-required="true">
    <div class="modal-content modal-sm onboarding">
      <img class="onboarding-mark" src="../../assets/icons/source/capnote.svg" alt="" />
      <h3 class="onboarding-title" data-i18n="profile.welcomeTitle">Capnote'a hoş geldiniz</h3>
      <p class="onboarding-text" data-i18n="profile.welcomeText">
        Başlamadan önce sizi tanıyalım. Adınız ve fotoğrafınız yalnızca bu bilgisayarda saklanır.
      </p>
      <button
        type="button"
        class="profile-avatar profile-avatar-xl"
        id="onboardingAvatar"
        data-i18n-title="profile.choosePhoto"
      ></button>
      <div class="onboarding-photo-actions">
        <button
          type="button"
          class="btn btn-secondary btn-small"
          id="onboardingPhoto"
          data-i18n="profile.choosePhoto"
        >
          Fotoğraf seç
        </button>
        <button
          type="button"
          class="btn btn-secondary btn-small hidden"
          id="onboardingRemovePhoto"
          data-i18n="profile.removePhoto"
        >
          Kaldır
        </button>
      </div>
      <small class="onboarding-hint" data-i18n="profile.photoDesc"
        >Seçilmezse adınızın baş harfi gösterilir</small
      >
      <input
        type="text"
        id="onboardingName"
        class="form-input onboarding-name"
        maxlength="40"
        data-i18n-placeholder="profile.namePlaceholder"
        placeholder="Adınızı girin"
      />
      <button type="button" class="btn btn-primary onboarding-start" id="onboardingStart">
        <span data-i18n="profile.start">Başla</span>
      </button>
    </div>
  </div>

  <!-- Confirm dialog -->
  <div id="confirmModal" class="modal hidden">
    <div class="modal-content modal-sm">
      <div class="modal-header">
        <div class="modal-title">
          <h3 data-i18n="modals.confirmAction">İşlemi Onayla</h3>
        </div>
        <button class="modal-close" id="closeConfirmModal">
          <i class="fas fa-times"></i>
        </button>
      </div>
      <div class="modal-body">
        <p id="confirmMessage" class="modal-text" data-i18n="modals.confirmMessage">
          Bu işlemi gerçekleştirmek istediğinizden emin misiniz?
        </p>
        <!-- An extra choice some confirmations offer (e.g. deleting a file note's file too) -->
        <label class="form-check confirm-option hidden" for="confirmOptionCheck">
          <input id="confirmOptionCheck" type="checkbox" />
          <span id="confirmOptionLabel"></span>
        </label>
        <label class="form-check confirm-option confirm-option-2 hidden" for="confirmOption2Check">
          <input id="confirmOption2Check" type="checkbox" />
          <span id="confirmOption2Label"></span>
        </label>
      </div>
      <div class="modal-footer">
        <button id="cancelBtn" class="btn btn-secondary" data-i18n="buttons.cancel">İptal</button>
        <button id="confirmBtn" class="btn btn-danger" data-i18n="buttons.confirm">Onayla</button>
      </div>
    </div>
  </div>

  <!-- Password Modal -->
  <div id="passwordModal" class="modal hidden">
    <div class="modal-content modal-sm">
      <div class="modal-header">
        <div class="modal-title">
          <h3 id="passwordModalTitle" data-i18n="modals.enterPassword">Şifre Girin</h3>
        </div>
        <button class="modal-close" id="closePasswordModal">
          <i class="fas fa-times"></i>
        </button>
      </div>
      <div class="modal-body">
        <p id="passwordMessage" class="modal-text form-message"></p>
        <div class="form-group">
          <label for="passwordInput" data-i18n="modals.password">Şifre:</label>
          <input
            type="password"
            id="passwordInput"
            class="form-input"
            data-i18n-placeholder="placeholders.password"
            placeholder="Şifre girin..."
            autocomplete="off"
          />
        </div>
      </div>
      <div class="modal-footer">
        <button id="cancelPasswordBtn" class="btn btn-secondary" data-i18n="buttons.cancel">
          İptal
        </button>
        <button id="confirmPasswordBtn" class="btn btn-primary" data-i18n="buttons.confirm">
          Onayla
        </button>
      </div>
    </div>
  </div>

  <!-- A new password for a note or folder, and its hint (lock-page.js, which adds the lines) -->
  <div id="lockModal" class="modal hidden">
    <div class="modal-content lock-box" role="dialog" aria-labelledby="lockModalTitle">
      <button class="modal-close" id="closeLockModal"><i class="fas fa-times"></i></button>
      <form autocomplete="off">
        <p class="lock-name"><span id="lockModalName"></span></p>
        <h3 id="lockModalTitle"></h3>
        <div class="lock-row"><em></em></div>
        <div class="lock-row"><em aria-live="polite"></em></div>
        <div class="lock-row">
          <input
            type="text"
            id="lockHint"
            maxlength="60"
            autocomplete="off"
            spellcheck="false"
            data-i18n-placeholder="lockPage.hintPlaceholder"
          />
          <em></em>
        </div>
        <div class="lock-foot">
          <p data-i18n="lockPage.warning"></p>
          <button type="submit" class="pw-go" id="confirmLockBtn" data-i18n-title="folderLock.lock">
            <i class="fas fa-lock"></i>
          </button>
        </div>
      </form>
    </div>
  </div>

  <!-- A new folder or note, or a folder's look (pencil-box.js); filled when it opens -->
  <div id="folderModal" class="modal hidden">
    <div class="modal-content look-box">
      <div class="modal-header">
        <div class="modal-title">
          <h3></h3>
        </div>
        <button class="modal-close" id="closeFolderModal">
          <i class="fas fa-times"></i>
        </button>
      </div>
      <div class="modal-body">
        <div class="look-name">
          <span class="look-badge" aria-hidden="true"><i></i></span>
          <input type="text" id="folderNameInput" maxlength="50" autocomplete="off" />
          <span class="look-measure" aria-hidden="true"></span>
          <svg class="look-line" viewBox="0 0 300 10" preserveAspectRatio="none" aria-hidden="true">
            <path d="M1 5C60 1 200 2 299 4" />
            <path d="M16 9C90 6.500 180 7 236 8" />
          </svg>
          <span class="look-held" aria-hidden="true"></span>
        </div>
        <div class="look-head">
          <b data-i18n="pencilBox.color">Renk</b>
          <span class="look-color-note"></span>
        </div>
        <div class="look-pencils" role="radiogroup"></div>
        <div class="look-head">
          <b data-i18n="pencilBox.icon">Simge</b>
          <span class="look-icon-note"></span>
        </div>
        <div class="look-icons" role="radiogroup"></div>
      </div>
      <div class="modal-footer">
        <button id="cancelFolderBtn" class="btn btn-secondary" data-i18n="buttons.cancel">
          İptal
        </button>
        <button id="createFolderBtn" class="btn btn-primary" data-i18n="buttons.create">
          Oluştur
        </button>
      </div>
    </div>
  </div>

  <!-- Note context menu (right-click on a note); labels are set when it opens -->
  <div id="noteContextMenu" class="context-menu menu hidden" role="menu">
    <button class="menu-item" data-action="favorite" role="menuitem">
      <i class="fas fa-heart tone-heart"></i>
      <span></span>
    </button>
    <button class="menu-item" data-action="pin" role="menuitem">
      <i class="fas fa-thumbtack tone-gold"></i>
      <span></span>
    </button>
    <button class="menu-item" data-action="lock" role="menuitem">
      <i class="fas fa-lock"></i>
      <span></span>
    </button>
    <button class="menu-item" data-action="relock" role="menuitem" hidden>
      <i class="fas fa-lock"></i>
      <span data-i18n="folderLock.relock">Şimdi kilitle</span>
    </button>
    <button class="menu-item" data-action="rename" role="menuitem">
      <i class="fas fa-pen"></i>
      <span data-i18n="modals.renameFolder">Yeniden Adlandır</span>
    </button>
    <button class="menu-item" data-action="look" role="menuitem">
      <i class="fas fa-palette"></i>
      <span data-i18n="noteLook.menu">Simge ve renk</span>
    </button>
    <button class="menu-item" data-action="duplicate" role="menuitem">
      <i class="fas fa-clone"></i>
      <span data-i18n="buttons.duplicate">Çoğalt</span>
    </button>
    <button class="menu-item" data-action="archive" role="menuitem">
      <i class="fas fa-box-archive"></i>
      <span data-i18n="archive.archive">Arşivle</span>
    </button>
    <button class="menu-item" data-action="saveTemplate" role="menuitem">
      <i class="fas fa-shapes"></i>
      <span data-i18n="noteTemplates.saveAs">Şablon olarak kaydet</span>
    </button>
    <div class="menu-divider" role="separator"></div>
    <button class="menu-item menu-item-danger" data-action="delete" role="menuitem">
      <i class="fas fa-trash"></i>
      <span data-i18n="messages.deleteNote">Notu Sil</span>
    </button>
  </div>

  <!-- Menu for a selection of several notes and folders (Ctrl/Cmd+click) -->
  <!-- Right-click on an empty spot of the notes area -->
  <div id="listContextMenu" class="context-menu menu hidden" role="menu">
    <button class="menu-item" data-action="newNote" role="menuitem">
      <i class="fas fa-pen-to-square"></i>
      <span data-i18n="listMenu.newNote">Yeni not</span>
    </button>
    <button class="menu-item" data-action="newFolder" role="menuitem">
      <i class="fas fa-folder-plus"></i>
      <span data-i18n="listMenu.newFolder">Klasör oluştur</span>
    </button>
  </div>
  <div id="selectionMenu" class="context-menu menu hidden" role="menu">
    <button class="menu-item" data-action="favorite" role="menuitem">
      <i class="fas fa-heart tone-heart"></i>
      <span></span>
    </button>
    <button class="menu-item" data-action="pin" role="menuitem">
      <i class="fas fa-thumbtack tone-gold"></i>
      <span></span>
    </button>
    <button class="menu-item" data-action="duplicate" role="menuitem">
      <i class="fas fa-clone"></i>
      <span data-i18n="buttons.duplicate">Çoğalt</span>
    </button>
    <button class="menu-item" data-action="pinFolders" role="menuitem">
      <i class="fas fa-thumbtack tone-gold"></i>
      <span></span>
    </button>
    <button class="menu-item" data-action="unfile" role="menuitem">
      <i class="fas fa-folder-minus"></i>
      <span data-i18n="selection.unfile">Klasörden çıkar</span>
    </button>
    <button class="menu-item" data-action="archive" role="menuitem">
      <i class="fas fa-box-archive"></i>
      <span data-i18n="archive.archive">Arşivle</span>
    </button>
    <div class="menu-divider" role="separator"></div>
    <button class="menu-item menu-item-danger" data-action="delete" role="menuitem">
      <i class="fas fa-trash"></i>
      <span></span>
    </button>
  </div>

  <!-- Folder context menu -->
  <div id="contextMenu" class="context-menu menu hidden" role="menu">
    <div class="menu-item" id="openFolderPageMenuItem" role="menuitem">
      <i class="fas fa-folder-open"></i>
      <span data-i18n="folderPage.open">Klasör sayfasını aç</span>
    </div>
    <div class="menu-item" id="newNoteInFolderMenuItem" role="menuitem">
      <i class="fas fa-file-circle-plus"></i>
      <span data-i18n="folders.newNote">Yeni not</span>
    </div>
    <div class="menu-item" id="newSubfolderMenuItem" role="menuitem">
      <i class="fas fa-folder-plus"></i>
      <span data-i18n="folders.newSubfolder">Yeni alt klasör</span>
    </div>
    <div class="menu-item" id="favoriteFolderMenuItem" role="menuitem">
      <i class="fas fa-heart tone-heart"></i>
      <span></span>
    </div>
    <div class="menu-item" id="pinFolderMenuItem" role="menuitem">
      <i class="fas fa-thumbtack tone-gold"></i>
      <span></span>
    </div>
    <div class="menu-item" id="lockFolderMenuItem" role="menuitem">
      <i class="fas fa-lock"></i>
      <span data-i18n="folderLock.lock">Kilitle</span>
    </div>
    <div class="menu-item" id="relockFolderMenuItem" role="menuitem" hidden>
      <i class="fas fa-lock"></i>
      <span data-i18n="folderLock.relock">Şimdi kilitle</span>
    </div>
    <div class="menu-item" id="archiveFolderMenuItem" role="menuitem">
      <i class="fas fa-box-archive"></i>
      <span data-i18n="archive.archive">Arşivle</span>
    </div>
    <div class="menu-item" id="changeFolderColorMenuItem" role="menuitem">
      <i class="fas fa-palette"></i>
      <span data-i18n="modals.changeFolderColor">Klasör Rengini Değiştir</span>
    </div>
    <div class="menu-item" id="renameFolderMenuItem" role="menuitem">
      <i class="fas fa-pen"></i>
      <span data-i18n="modals.renameFolder">Yeniden Adlandır</span>
    </div>
    <div class="menu-divider" role="separator"></div>
    <div class="menu-item menu-item-danger" id="deleteFolderMenuItem" role="menuitem">
      <i class="fas fa-trash"></i>
      <span data-i18n="modals.deleteFolder">Klasörü Sil</span>
    </div>
  </div>

  <!-- Folder Color Modal (custom picker with Save) -->
  <div id="folderColorModal" class="modal hidden">
    <div class="modal-content modal-sm">
      <div class="modal-header">
        <div class="modal-title">
          <h3 data-i18n="modals.selectFolderColor">Klasör Rengi Seç</h3>
        </div>
        <button class="modal-close" id="closeFolderColorModal">
          <i class="fas fa-times"></i>
        </button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label for="folderColorInput" data-i18n="modals.color">Renk</label>
          <input type="color" id="folderColorInput" class="form-input form-color" />
        </div>
      </div>
      <div class="modal-footer">
        <button id="cancelFolderColorBtn" class="btn btn-secondary" data-i18n="buttons.cancel">
          İptal
        </button>
        <button id="saveFolderColorBtn" class="btn btn-primary" data-i18n="buttons.save">
          Kaydet
        </button>
      </div>
    </div>
  </div>
`;
