// Markup of the settings page: one long page read like a note, over everything but the title bar and
// the rail. Its title and a search at the top, a contents list at the left, then the groups; a group
// is a heading and sections, a section a label by hand and rows of settings.

export const SETTINGS_DIALOG = /* HTML */ `
  <!-- Settings page (a dialog in how it opens and closes, a page in how it looks) -->
  <div id="settingsModal" class="modal settings-page hidden" role="dialog">
    <div class="modal-content settings-modal">
      <div class="settings-grid settings-head">
        <h3 class="settings-nav-title" data-i18n="nav.settings">Ayarlar</h3>
        <label class="settings-search" id="settingsSearch">
          <i class="fas fa-magnifying-glass"></i>
          <input
            type="text"
            id="settingsSearchInput"
            data-i18n-placeholder="settings.search"
            placeholder="Ayarlarda ara"
            autocomplete="off"
            spellcheck="false"
          />
          <span class="settings-search-count" role="status"></span>
          <button
            type="button"
            class="settings-search-clear"
            id="settingsSearchClear"
            data-i18n-title="settings.clearSearch"
            hidden
          >
            <i class="fas fa-times"></i>
          </button>
        </label>
      </div>
      <button class="modal-close settings-close" id="closeSettingsModal">
        <i class="fas fa-times"></i>
      </button>

      <div class="settings-scroll">
        <div class="settings-grid">
          <nav class="settings-nav">
            <div class="settings-tabs">
              <button class="settings-tab active" data-tab="general">
                <span data-i18n="sections.general">Genel</span><em></em>
              </button>
              <button class="settings-tab" data-tab="appearance">
                <span data-i18n="sections.appearance">Görünüm</span><em></em>
              </button>
              <button class="settings-tab" data-tab="notifications">
                <span data-i18n="sections.notifications">Bildirimler</span><em></em>
              </button>
              <button class="settings-tab" data-tab="system">
                <span data-i18n="sections.system">Sistem</span><em></em>
              </button>
              <button class="settings-tab" data-tab="data">
                <span data-i18n="sections.dataManagement">Veri Yönetimi</span><em></em>
              </button>
              <button class="settings-tab" data-tab="shortcuts">
                <span data-i18n="shortcuts.tab">Kısayollar</span><em></em>
              </button>
              <button class="settings-tab" data-tab="about">
                <span data-i18n="sections.about">Hakkında</span><em></em>
              </button>
              <i class="settings-tabs-pen" aria-hidden="true"></i>
            </div>
          </nav>
          <div class="settings-content">
            <!-- General -->
            <div class="settings-tab-content" data-content="general">
              <h4 class="settings-title"><span data-i18n="sections.general">Genel</span></h4>
              <section class="settings-section">
                <h5 class="section-label" data-i18n="profile.title">Profil</h5>
                <div class="settings-group">
                  <div class="setting-item profile-setting">
                    <button
                      type="button"
                      class="profile-avatar profile-avatar-lg"
                      id="settingsAvatar"
                      data-i18n-title="profile.choosePhoto"
                    ></button>
                    <div class="profile-name-field">
                      <label for="profileNameInput" data-i18n="profile.displayName"
                        >Görünen ad</label
                      >
                      <input
                        type="text"
                        id="profileNameInput"
                        class="form-input form-input-sm profile-name-input"
                        maxlength="40"
                        data-i18n-placeholder="profile.namePlaceholder"
                        placeholder="Adınızı girin"
                      />
                    </div>
                    <div class="profile-photo-actions">
                      <button
                        type="button"
                        class="btn btn-secondary btn-small"
                        id="removeAvatarBtn"
                        data-i18n="profile.removePhoto"
                      >
                        Kaldır
                      </button>
                      <button
                        type="button"
                        class="btn btn-secondary btn-small"
                        id="chooseAvatarBtn"
                      >
                        <i class="fas fa-image"></i>
                        <span data-i18n="profile.choosePhoto">Fotoğraf seç</span>
                      </button>
                    </div>
                  </div>
                </div>
              </section>
              <section class="settings-section">
                <h5 class="section-label" data-i18n="sections.app">Uygulama</h5>
                <div class="settings-group">
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.language">Dil</label>
                      <small data-i18n="settings.languageDesc">Arayüz dilini değiştirir</small>
                    </div>
                    <select id="languageSelect" class="select-small">
                      <option value="tr">Türkçe</option>
                      <option value="en">English</option>
                    </select>
                  </div>
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.startupPage">Açılışta gösterilecek sayfa</label>
                      <small data-i18n="settings.startupPageDesc"
                        >Capnote açıldığında gösterilecek sayfayı belirler</small
                      >
                    </div>
                    <select id="startupPageSelect" class="select-small">
                      <option value="lastNote" data-i18n="settings.startupLastNote">
                        Son açılan not
                      </option>
                      <option value="home" data-i18n="settings.startupHome">Giriş sayfası</option>
                      <option value="newNote" data-i18n="settings.startupNewNote">Yeni not</option>
                      <option value="todos" data-i18n="nav.todos">Görevler</option>
                      <option value="reminders" data-i18n="nav.reminders">Hatırlatmalar</option>
                    </select>
                  </div>
                </div>
              </section>
              <section class="settings-section">
                <h5 class="section-label" data-i18n="sections.notes">Notlar</h5>
                <div class="settings-group">
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.onNoteDelete">Not silindiğinde</label>
                      <small data-i18n="settings.onNoteDeleteDesc"
                        >Bir not silindikten sonra gösterilecek sayfayı belirler</small
                      >
                    </div>
                    <select id="onNoteDeleteSelect" class="select-small">
                      <option value="lastNote" data-i18n="settings.openLastNote">
                        Son açılan not
                      </option>
                      <option value="home" data-i18n="settings.openHome">Giriş sayfası</option>
                    </select>
                  </div>
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.autoFormat">Otomatik biçimlendirme</label>
                      <small data-i18n="settings.autoFormatDesc"
                        >Satır başı işaretlerini listeye, adresleri bağlantıya dönüştürür</small
                      >
                    </div>
                    <label class="toggle-switch">
                      <input type="checkbox" id="autoFormatToggle" checked />
                      <span class="toggle-slider"></span>
                    </label>
                  </div>
                </div>
              </section>
              <section class="settings-section">
                <h5 class="section-label" data-i18n="sections.lock">Kilit</h5>
                <div class="settings-group">
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.relockOn">Yeniden kilitleme</label>
                      <small data-i18n="settings.relockOnDesc"
                        >Açılan kilidin ne zaman yeniden kapanacağını belirler</small
                      >
                    </div>
                    <select id="relockOnSelect" class="select-small">
                      <option value="leave" data-i18n="settings.relockOnLeave">Kapatılınca</option>
                      <option value="quit" data-i18n="settings.relockOnQuit">
                        Çıkış yapılınca
                      </option>
                    </select>
                  </div>
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.idleLock">Boşta kalınca kilitle</label>
                      <small data-i18n="settings.idleLockDesc"
                        >Ekran kilitlenince veya bilgisayar boşta kalınca kilitleri kapatır</small
                      >
                    </div>
                    <select id="idleLockSelect" class="select-small">
                      <option value="0" data-i18n="settings.idleLockOff">Kapalı</option>
                      <option value="1" data-i18n="settings.idleLock1">1 dakika</option>
                      <option value="5" data-i18n="settings.idleLock5">5 dakika</option>
                      <option value="15" data-i18n="settings.idleLock15">15 dakika</option>
                      <option value="30" data-i18n="settings.idleLock30">30 dakika</option>
                    </select>
                  </div>
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.hideLockedTitles"
                        >Kilitli notlarda başlıkları gizle</label
                      >
                      <small data-i18n="settings.hideLockedTitlesDesc"
                        >Başlıkları, etiketleri ve klasör adlarını da şifreler</small
                      >
                    </div>
                    <label class="toggle-switch">
                      <input type="checkbox" id="hideLockedTitlesToggle" />
                      <span class="toggle-slider"></span>
                    </label>
                  </div>
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.lockedMoodInOverview"
                        >Kilitli notlar genel bakışta</label
                      >
                      <small data-i18n="settings.lockedMoodInOverviewDesc"
                        >Ruh hali ve hava durumu dağılımlarına kilitli notları da dahil eder</small
                      >
                    </div>
                    <label class="toggle-switch">
                      <input type="checkbox" id="lockedMoodToggle" />
                      <span class="toggle-slider"></span>
                    </label>
                  </div>
                </div>
              </section>
            </div>

            <!-- Appearance -->
            <div class="settings-tab-content" data-content="appearance">
              <h4 class="settings-title"><span data-i18n="sections.appearance">Görünüm</span></h4>
              <section class="settings-section">
                <h5 class="section-label" data-i18n="sections.colorTheme">Renk ve tema</h5>
                <div class="settings-group">
                  <div class="setting-item theme-setting">
                    <div class="setting-info">
                      <label data-i18n="settings.theme">Tema</label>
                      <small data-i18n="settings.themeDesc"
                        >Açık, koyu ya da sistemle aynı görünümü belirler.</small
                      >
                    </div>
                    <div class="theme-choices" id="themeChoices" role="radiogroup">
                      <button
                        type="button"
                        class="theme-choice"
                        data-theme-choice="light"
                        role="radio"
                      >
                        <span class="theme-preview is-light"
                          ><span class="theme-preview-rail"></span
                          ><span class="theme-preview-side"
                            ><i class="is-accent"></i><i></i><i></i><i></i></span
                          ><span class="theme-preview-main"
                            ><i class="is-title"></i><i></i><i class="is-long"></i
                            ><i class="is-short"></i></span></span
                        ><span class="theme-choice-name" data-i18n="settings.themeLight">Açık</span>
                      </button>
                      <button
                        type="button"
                        class="theme-choice"
                        data-theme-choice="dark"
                        role="radio"
                      >
                        <span class="theme-preview is-dark"
                          ><span class="theme-preview-rail"></span
                          ><span class="theme-preview-side"
                            ><i class="is-accent"></i><i></i><i></i><i></i></span
                          ><span class="theme-preview-main"
                            ><i class="is-title"></i><i></i><i class="is-long"></i
                            ><i class="is-short"></i></span></span
                        ><span class="theme-choice-name" data-i18n="settings.themeDark">Koyu</span>
                      </button>
                      <button
                        type="button"
                        class="theme-choice"
                        data-theme-choice="system"
                        role="radio"
                      >
                        <span class="theme-preview is-system"
                          ><span class="theme-preview is-dark"
                            ><span class="theme-preview-rail"></span
                            ><span class="theme-preview-side"
                              ><i class="is-accent"></i><i></i><i></i><i></i></span
                            ><span class="theme-preview-main"
                              ><i class="is-title"></i><i></i><i class="is-long"></i
                              ><i class="is-short"></i></span></span
                          ><span class="theme-preview is-light"
                            ><span class="theme-preview-rail"></span
                            ><span class="theme-preview-side"
                              ><i class="is-accent"></i><i></i><i></i><i></i></span
                            ><span class="theme-preview-main"
                              ><i class="is-title"></i><i></i><i class="is-long"></i
                              ><i class="is-short"></i></span></span></span
                        ><span class="theme-choice-name" data-i18n="settings.themeSystem"
                          >Sistemle aynı</span
                        >
                      </button>
                    </div>
                  </div>
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.accentColor">Vurgu Rengi</label>
                      <small data-i18n="settings.accentColorDesc"
                        >Arayüzün vurgu rengini belirler</small
                      >
                    </div>
                    <div class="theme-swatches">
                      <button
                        class="swatch-btn"
                        id="accentYellow"
                        data-i18n-title="titles.yellow"
                        data-i18n-aria-label="titles.yellow"
                        data-color="#f59e0b"
                      ></button>
                      <button
                        class="swatch-btn"
                        id="accentCherry"
                        data-i18n-title="titles.cherryRed"
                        data-i18n-aria-label="titles.cherryRed"
                        data-color="#e11d48"
                      ></button>
                      <button
                        class="swatch-btn"
                        id="accentApple"
                        data-i18n-title="titles.appleGreen"
                        data-i18n-aria-label="titles.appleGreen"
                        data-color="#22c55e"
                      ></button>
                      <button
                        class="swatch-btn"
                        id="accentPurple"
                        data-i18n-title="titles.purple"
                        data-i18n-aria-label="titles.purple"
                        data-color="#8b5cf6"
                      ></button>
                      <button
                        class="swatch-btn"
                        id="accentBlue"
                        data-i18n-title="titles.blue"
                        data-i18n-aria-label="titles.blue"
                        data-color="#3b82f6"
                      ></button>
                    </div>
                  </div>
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.syncFolderAccent"
                        >Klasörleri vurgu renginde göster</label
                      >
                      <small data-i18n="settings.syncFolderAccentDesc"
                        >Tüm klasör simgeleri seçili vurgu rengini alır.</small
                      >
                    </div>
                    <label class="toggle-switch">
                      <input type="checkbox" id="syncFolderAccentToggle" />
                      <span class="toggle-slider"></span>
                    </label>
                  </div>
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.noteAccent">Notlarda not rengini kullan</label>
                      <small data-i18n="settings.noteAccentDesc"
                        >Vurgular not simgesinin, rengi yoksa klasörünün rengini alır.</small
                      >
                    </div>
                    <label class="toggle-switch">
                      <input type="checkbox" id="noteAccentToggle" />
                      <span class="toggle-slider"></span>
                    </label>
                  </div>
                </div>
              </section>
              <section class="settings-section">
                <h5 class="section-label" data-i18n="sections.listNote">Liste ve not</h5>
                <div class="settings-group">
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.compactList">Kompakt liste</label>
                      <small data-i18n="settings.compactListDesc"
                        >Notları ve klasörleri daha sık, ağaç görünümünde listeler</small
                      >
                    </div>
                    <label class="toggle-switch">
                      <input type="checkbox" id="compactListToggle" />
                      <span class="toggle-slider"></span>
                    </label>
                  </div>
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.noteMinimap">Not haritası</label>
                      <small data-i18n="settings.noteMinimapDesc"
                        >Notun sağında gezinmek için küçük bir önizleme gösterir</small
                      >
                    </div>
                    <label class="toggle-switch">
                      <input type="checkbox" id="noteMinimapToggle" />
                      <span class="toggle-slider"></span>
                    </label>
                  </div>
                </div>
              </section>
            </div>

            <!-- Notifications -->
            <div class="settings-tab-content" data-content="notifications">
              <h4 class="settings-title">
                <span data-i18n="sections.notifications">Bildirimler</span>
              </h4>
              <section class="settings-section">
                <div class="settings-group">
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.reminderSound">Hatırlatma sesi</label>
                      <small data-i18n="settings.reminderSoundDesc"
                        >Hatırlatma zamanı geldiğinde çalınacak sesi belirler</small
                      >
                    </div>
                    <select id="reminderSoundSelect" class="select-small">
                      <option value="capnote" data-i18n="settings.soundCapnote">Capnote</option>
                      <option value="bell" data-i18n="settings.soundBell">Zil</option>
                      <option value="soft" data-i18n="settings.soundSoft">Yumuşak</option>
                      <option value="drop" data-i18n="settings.soundDrop">Damla</option>
                      <option value="digital" data-i18n="settings.soundDigital">Dijital</option>
                      <option value="system" data-i18n="settings.soundSystem">Sistem sesi</option>
                      <option value="none" data-i18n="settings.soundNone">Sessiz</option>
                    </select>
                  </div>
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.systemNotifications">Sistem bildirimleri</label>
                      <small data-i18n="settings.systemNotificationsDesc"
                        >Hatırlatmalar için işletim sistemi bildirimlerini gösterir</small
                      >
                    </div>
                    <label class="toggle-switch">
                      <input type="checkbox" id="toggleNativeNotifications" />
                      <span class="toggle-slider"></span>
                    </label>
                  </div>
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.testNotification">Test bildirimi</label>
                      <small data-i18n="settings.testNotificationDesc"
                        >Seçili ses ve ayarlarla örnek bir bildirim gönderir.</small
                      >
                    </div>
                    <button
                      type="button"
                      id="testNativeNotifBtn"
                      class="btn btn-secondary btn-small"
                    >
                      <span data-i18n="buttons.send">Gönder</span>
                    </button>
                  </div>
                </div>
              </section>
            </div>

            <!-- System -->
            <div class="settings-tab-content" data-content="system">
              <h4 class="settings-title"><span data-i18n="sections.system">Sistem</span></h4>
              <section class="settings-section">
                <h5 class="section-label" data-i18n="sections.startAndClose"></h5>
                <div class="settings-group">
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.startAtLogin">Başlangıçta çalıştır</label>
                      <small data-i18n="settings.startAtLoginDesc"
                        >Capnote oturum açıldığında sistem tepsisinde başlar</small
                      >
                    </div>
                    <label class="toggle-switch">
                      <input type="checkbox" id="startAtLoginToggle" />
                      <span class="toggle-slider"></span>
                    </label>
                  </div>
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.closeToTray"
                        >Pencereyi kapatınca tepsiye küçült</label
                      >
                      <small data-i18n="settings.closeToTrayDesc"
                        >Kapat düğmesi uygulamayı sistem tepsisine küçültür</small
                      >
                    </div>
                    <label class="toggle-switch">
                      <input type="checkbox" id="closeToTrayToggle" />
                      <span class="toggle-slider"></span>
                    </label>
                  </div>
                </div>
              </section>

              <section class="settings-section">
                <h5 class="section-label" data-i18n="sections.withWindows"></h5>
                <div class="settings-group">
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.quickNoteShortcut">Hızlı not kısayolu</label>
                      <div class="setting-with-keys">
                        <small data-i18n="settings.quickNoteShortcutDesc"
                          >Her yerden hızlı not penceresini açar.</small
                        >
                        <span class="shortcut-keys"><kbd>Ctrl</kbd><kbd>Alt</kbd><kbd>N</kbd></span>
                      </div>
                    </div>
                    <label class="toggle-switch">
                      <input type="checkbox" id="quickNoteShortcutToggle" />
                      <span class="toggle-slider"></span>
                    </label>
                  </div>
                  <div class="setting-item" id="fileContextMenuItem">
                    <div class="setting-info">
                      <label data-i18n="settings.fileContextMenu">Sağ tık menüsünde Capnote</label>
                      <small data-i18n="settings.fileContextMenuDesc"
                        >.md, .txt ve .html dosyalarına “Capnote ile düzenle” seçeneği ekler</small
                      >
                    </div>
                    <label class="toggle-switch">
                      <input type="checkbox" id="fileContextMenuToggle" />
                      <span class="toggle-slider"></span>
                    </label>
                  </div>
                </div>
              </section>

              <section class="settings-section">
                <h5 class="section-label" data-i18n="sections.performance"></h5>
                <div class="settings-group">
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.hardwareAcceleration">Donanım hızlandırma</label>
                      <small data-i18n="settings.hardwareAccelerationDesc"
                        >Pencereyi ekran kartıyla çizer; kapatıldığında daha az bellek
                        kullanır</small
                      >
                    </div>
                    <label class="toggle-switch">
                      <input type="checkbox" id="hardwareAccelerationToggle" />
                      <span class="toggle-slider"></span>
                    </label>
                  </div>
                </div>
              </section>
            </div>

            <!-- Data management -->
            <div class="settings-tab-content" data-content="data">
              <h4 class="settings-title">
                <span data-i18n="sections.dataManagement">Veri Yönetimi</span>
              </h4>

              <section class="settings-section">
                <h5 class="section-label" data-i18n="sections.dataImportExport">
                  Verileri İçe/Dışa Aktar
                </h5>
                <div class="settings-group">
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="transfer.exportLabel">Dışa aktar</label>
                      <small data-i18n="transfer.exportDesc"
                        >Tek yedek (.json) ya da Markdown dosyaları (.md)</small
                      >
                    </div>
                    <button id="exportDataBtn" class="btn-tinted btn-small">
                      <i class="fas fa-download"></i>
                      <span data-i18n="buttons.export">Dışa Aktar</span>
                    </button>
                  </div>
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="transfer.importLabel">İçe aktar</label>
                      <small data-i18n="transfer.importDesc"
                        >Capnote yedekleri (.json) ve Markdown dosyaları (.md)</small
                      >
                    </div>
                    <button id="importDataBtn" class="btn-tinted btn-small">
                      <i class="fas fa-upload"></i>
                      <span data-i18n="buttons.import">İçe Aktar</span>
                    </button>
                  </div>
                </div>
              </section>

              <section class="settings-section">
                <h5 class="section-label" data-i18n="sections.autoBackups">Otomatik Yedekler</h5>
                <p class="settings-section-desc" data-i18n="autoBackup.desc">
                  Capnote her gün ilk değişiklikten önce tüm verilerin bir kopyasını alır; son 7 gün
                  saklanır. Geri yüklemek notları, klasörleri, hatırlatmaları ve yapılacakları o
                  güne döndürür; ayarlar değişmez. Şu anki verileriniz de ayrıca saklanır.
                </p>
                <div class="settings-group" id="autoBackupsList"></div>
              </section>

              <section class="settings-section">
                <h5 class="section-label" data-i18n="sections.clearData">Verileri Temizle</h5>
                <div class="settings-group">
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.deleteAllContent">Tüm İçeriği Sil</label>
                      <small data-i18n="settings.deleteAllContentDesc"
                        >Notları, klasörleri, hatırlatmaları ve şablonları siler; ayarlar
                        korunur</small
                      >
                    </div>
                    <button id="clearAllDataBtn" class="btn-outline btn-small btn-danger">
                      <i class="fas fa-trash"></i>
                      <span data-i18n="buttons.delete">Sil</span>
                    </button>
                  </div>
                  <div class="setting-item">
                    <div class="setting-info">
                      <label data-i18n="settings.resetApp">Uygulamayı Sıfırla</label>
                      <small data-i18n="settings.resetAppDesc"
                        >Notlar, klasörler ve ayarlar dahil her şeyi sıfırlar</small
                      >
                    </div>
                    <button id="clearAllContentBtn" class="btn-outline btn-small btn-danger">
                      <i class="fas fa-rotate-left"></i>
                      <span data-i18n="buttons.reset">Sıfırla</span>
                    </button>
                  </div>
                </div>
              </section>
            </div>

            <!-- The keyboard shortcuts, by where they work, in two columns -->
            <div class="settings-tab-content" data-content="shortcuts">
              <h4 class="settings-title"><span data-i18n="shortcuts.tab">Kısayollar</span></h4>
              <section class="settings-section">
                <h5 class="section-label" data-i18n="shortcuts.group_general">Genel</h5>
                <div class="settings-group">
                  <div class="setting-item shortcut-item">
                    <span class="shortcut-name" data-i18n="shortcuts.palette">Komut paleti</span>
                    <span class="shortcut-keys"><kbd>Ctrl</kbd><kbd>K</kbd></span>
                  </div>
                  <div class="setting-item shortcut-item">
                    <span class="shortcut-name" data-i18n="shortcuts.newNote">Yeni not</span>
                    <span class="shortcut-keys"><kbd>Ctrl</kbd><kbd>N</kbd></span>
                  </div>
                  <div class="setting-item shortcut-item">
                    <span class="shortcut-name" data-i18n="shortcuts.search">Notlarda ara</span>
                    <span class="shortcut-keys"><kbd>Ctrl</kbd><kbd>Shift</kbd><kbd>F</kbd></span>
                  </div>
                  <div class="setting-item shortcut-item">
                    <span class="shortcut-name" data-i18n="shortcuts.quickNote"
                      >Hızlı not (her yerden)</span
                    >
                    <span class="shortcut-keys"><kbd>Ctrl</kbd><kbd>Alt</kbd><kbd>N</kbd></span>
                  </div>
                </div>
              </section>
              <section class="settings-section">
                <h5 class="section-label" data-i18n="shortcuts.group_openNote">Açık not</h5>
                <div class="settings-group">
                  <div class="setting-item shortcut-item">
                    <span class="shortcut-name" data-i18n="shortcuts.edit">Düzenle</span>
                    <span class="shortcut-keys"><kbd>Ctrl</kbd><kbd>E</kbd></span>
                  </div>
                  <div class="setting-item shortcut-item">
                    <span class="shortcut-name" data-i18n="shortcuts.duplicate">Çoğalt</span>
                    <span class="shortcut-keys"><kbd>Ctrl</kbd><kbd>D</kbd></span>
                  </div>
                  <div class="setting-item shortcut-item">
                    <span class="shortcut-name" data-i18n="shortcuts.delete">Sil</span>
                    <span class="shortcut-keys"><kbd>Delete</kbd></span>
                  </div>
                  <div class="setting-item shortcut-item">
                    <span class="shortcut-name" data-i18n="shortcuts.find">Notta bul</span>
                    <span class="shortcut-keys"><kbd>Ctrl</kbd><kbd>F</kbd></span>
                  </div>
                  <div class="setting-item shortcut-item">
                    <span class="shortcut-name" data-i18n="shortcuts.replace">Bul ve değiştir</span>
                    <span class="shortcut-keys"><kbd>Ctrl</kbd><kbd>H</kbd></span>
                  </div>
                  <div class="setting-item shortcut-item">
                    <span class="shortcut-name" data-i18n="shortcuts.selectAll"
                      >Notun tamamını seç</span
                    >
                    <span class="shortcut-keys"><kbd>Ctrl</kbd><kbd>A</kbd></span>
                  </div>
                </div>
              </section>
              <section class="settings-section">
                <h5 class="section-label" data-i18n="shortcuts.group_editor">Editör</h5>
                <div class="settings-group">
                  <div class="setting-item shortcut-item">
                    <span class="shortcut-name" data-i18n="shortcuts.bold">Kalın</span>
                    <span class="shortcut-keys"><kbd>Ctrl</kbd><kbd>B</kbd></span>
                  </div>
                  <div class="setting-item shortcut-item">
                    <span class="shortcut-name" data-i18n="shortcuts.italic">İtalik</span>
                    <span class="shortcut-keys"><kbd>Ctrl</kbd><kbd>I</kbd></span>
                  </div>
                  <div class="setting-item shortcut-item">
                    <span class="shortcut-name" data-i18n="shortcuts.link">Bağlantı ekle</span>
                    <span class="shortcut-keys"><kbd>Ctrl</kbd><kbd>K</kbd></span>
                  </div>
                  <div class="setting-item shortcut-item">
                    <span class="shortcut-name" data-i18n="shortcuts.undo">Geri al</span>
                    <span class="shortcut-keys"><kbd>Ctrl</kbd><kbd>Z</kbd></span>
                  </div>
                  <div class="setting-item shortcut-item">
                    <span class="shortcut-name" data-i18n="shortcuts.redo">Yinele</span>
                    <span class="shortcut-keys"><kbd>Ctrl</kbd><kbd>Y</kbd></span>
                  </div>
                  <div class="setting-item shortcut-item">
                    <span class="shortcut-name" data-i18n="shortcuts.copyLine"
                      >Seçim yokken satırı kopyala</span
                    >
                    <span class="shortcut-keys"><kbd>Ctrl</kbd><kbd>C</kbd></span>
                  </div>
                  <div class="setting-item shortcut-item">
                    <span class="shortcut-name" data-i18n="shortcuts.slash"
                      >Komut menüsü (satır başında)</span
                    >
                    <span class="shortcut-keys"><kbd>/</kbd></span>
                  </div>
                  <div class="setting-item shortcut-item">
                    <span class="shortcut-name" data-i18n="shortcuts.taskList"
                      >Görev listesi (satır başında)</span
                    >
                    <span class="shortcut-keys"
                      ><kbd>[]</kbd><kbd data-i18n="shortcuts.space">Boşluk</kbd></span
                    >
                  </div>
                </div>
              </section>
              <section class="settings-section">
                <h5 class="section-label" data-i18n="shortcuts.group_anywhere">Her yerde</h5>
                <div class="settings-group">
                  <div class="setting-item shortcut-item">
                    <span class="shortcut-name" data-i18n="shortcuts.escape">Kapat / geri çık</span>
                    <span class="shortcut-keys"><kbd>Esc</kbd></span>
                  </div>
                </div>
              </section>
            </div>

            <!-- About -->
            <div class="settings-tab-content" data-content="about">
              <h4 class="settings-title"><span data-i18n="sections.about">Hakkında</span></h4>
              <section class="settings-section">
                <div class="settings-group">
                  <div class="setting-item about-app">
                    <img src="../../assets/icons/source/capnote.svg" alt="" />
                    <div class="setting-info">
                      <label>Capnote</label>
                      <small id="appVersionLabel"></small>
                    </div>
                  </div>
                  <div class="setting-item about-update" id="aboutUpdate">
                    <i class="fas fa-circle-check" aria-hidden="true"></i>
                    <div class="setting-info">
                      <label id="updateStatusText"></label>
                      <small id="updateStatusHint"></small>
                    </div>
                    <button id="updateActionBtn" class="btn btn-secondary btn-small"></button>
                  </div>
                  <a
                    class="setting-item about-link"
                    id="aboutNews"
                    href="https://github.com/Enesuygurs/capnote/releases"
                    target="_blank"
                  >
                    <i class="fas fa-wand-magic-sparkles" aria-hidden="true"></i>
                    <span class="setting-info">
                      <label data-i18n="about.news">Bu sürümdeki yenilikler</label>
                    </span>
                  </a>
                  <a
                    class="setting-item about-link"
                    href="https://github.com/Enesuygurs/capnote"
                    target="_blank"
                  >
                    <i class="fab fa-github" aria-hidden="true"></i>
                    <span class="setting-info">
                      <label data-i18n="about.github">GitHub sayfası</label>
                    </span>
                  </a>
                  <a
                    class="setting-item about-link"
                    href="https://github.com/Enesuygurs/capnote/issues"
                    target="_blank"
                  >
                    <i class="fas fa-bug" aria-hidden="true"></i>
                    <span class="setting-info">
                      <label data-i18n="about.issue">Sorun bildir</label>
                    </span>
                  </a>
                </div>
              </section>
            </div>

            <!-- Nothing found -->
            <div class="settings-none" hidden>
              <p></p>
              <button
                type="button"
                class="btn btn-tinted btn-small"
                data-i18n="settings.clearSearch"
              >
                Aramayı temizle
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
`;
