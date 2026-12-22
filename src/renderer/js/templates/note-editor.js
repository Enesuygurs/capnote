// Markup of the note editor: header, formatting toolbar, editing area and sidebar

export const NOTE_EDITOR = /* HTML */ `
  <!-- Note editor -->
  <div id="noteEditor" class="note-editor hidden">
    <!-- The bar across the top, in the place of the reading view's: the formatting tools at the
         left (the heading levels, bold to strikethrough, the colors, alignment, lists and tasks,
         things to insert; the longer choices in small menus that open under their button) and the
         view controls at the right -->
    <div class="editor-bar">
      <div class="formatting-toolbar">
        <!-- The six heading levels of Markdown: a click makes the line that heading, a click on the
           level it already is makes it text again -->
        <div class="format-group heading-group">
          <button class="format-btn heading-btn" data-heading="h1" data-i18n-title="blockStyle.h1">
            H1
          </button>
          <button class="format-btn heading-btn" data-heading="h2" data-i18n-title="blockStyle.h2">
            H2
          </button>
          <button class="format-btn heading-btn" data-heading="h3" data-i18n-title="blockStyle.h3">
            H3
          </button>
          <button class="format-btn heading-btn" data-heading="h4" data-i18n-title="blockStyle.h4">
            H4
          </button>
          <button class="format-btn heading-btn" data-heading="h5" data-i18n-title="blockStyle.h5">
            H5
          </button>
          <button class="format-btn heading-btn" data-heading="h6" data-i18n-title="blockStyle.h6">
            H6
          </button>
        </div>

        <div class="format-group">
          <button class="format-btn" data-format="bold" data-i18n-title="titles.bold">
            <i class="fas fa-bold"></i>
          </button>
          <button class="format-btn" data-format="italic" data-i18n-title="titles.italic">
            <i class="fas fa-italic"></i>
          </button>
          <button class="format-btn" data-format="underline" data-i18n-title="titles.underline">
            <i class="fas fa-underline"></i>
          </button>
          <button
            class="format-btn"
            data-format="strikeThrough"
            data-i18n-title="titles.strikethrough"
          >
            <i class="fas fa-strikethrough"></i>
          </button>
        </div>

        <!-- The colors: a few to choose from, and any other with the round picker -->
        <div class="format-group">
          <div class="toolbar-menu color-menu" id="textColorMenu">
            <button
              type="button"
              class="format-btn toolbar-menu-trigger"
              data-i18n-title="titles.textColor"
              aria-haspopup="true"
              aria-expanded="false"
            >
              <span class="format-ink"><i class="fas fa-font"></i><u></u></span>
              <i class="fas fa-chevron-down toolbar-caret"></i>
            </button>
            <div class="toolbar-popover menu toolbar-popover-row hidden">
              <input
                type="color"
                id="textColor"
                class="color-picker"
                value="#363636"
                data-i18n-title="toolbar.otherColor"
              />
            </div>
          </div>
          <div class="toolbar-menu color-menu" id="bgColorMenu">
            <button
              type="button"
              class="format-btn toolbar-menu-trigger"
              data-i18n-title="titles.bgColor"
              aria-haspopup="true"
              aria-expanded="false"
            >
              <span class="format-ink"><i class="fas fa-highlighter"></i><u></u></span>
              <i class="fas fa-chevron-down toolbar-caret"></i>
            </button>
            <div class="toolbar-popover menu toolbar-popover-row hidden">
              <input
                type="color"
                id="bgColor"
                class="color-picker"
                value="#ffffff"
                data-i18n-title="toolbar.otherColor"
              />
            </div>
          </div>
        </div>

        <div class="format-group">
          <div class="toolbar-menu" id="alignMenu">
            <button
              type="button"
              class="format-btn toolbar-menu-trigger"
              data-i18n-title="toolbar.align"
              aria-haspopup="true"
              aria-expanded="false"
            >
              <i class="fas fa-align-left align-icon"></i>
              <i class="fas fa-chevron-down toolbar-caret"></i>
            </button>
            <div class="toolbar-popover menu toolbar-popover-list hidden">
              <button class="format-btn" data-align="left" data-i18n-title="titles.alignLeft">
                <i class="fas fa-align-left"></i>
                <span data-i18n="titles.alignLeft"></span>
              </button>
              <button class="format-btn" data-align="center" data-i18n-title="titles.alignCenter">
                <i class="fas fa-align-center"></i>
                <span data-i18n="titles.alignCenter"></span>
              </button>
              <button class="format-btn" data-align="right" data-i18n-title="titles.alignRight">
                <i class="fas fa-align-right"></i>
                <span data-i18n="titles.alignRight"></span>
              </button>
              <button class="format-btn" data-align="justify" data-i18n-title="titles.alignJustify">
                <i class="fas fa-align-justify"></i>
                <span data-i18n="titles.alignJustify"></span>
              </button>
            </div>
          </div>
          <div class="toolbar-menu" id="listMenu">
            <button
              type="button"
              class="format-btn toolbar-menu-trigger"
              data-i18n-title="toolbar.lists"
              aria-haspopup="true"
              aria-expanded="false"
            >
              <i class="fas fa-list-ul"></i>
              <i class="fas fa-chevron-down toolbar-caret"></i>
            </button>
            <div class="toolbar-popover menu toolbar-popover-list hidden">
              <button class="format-btn" id="insertList" data-i18n-title="titles.bulletList">
                <i class="fas fa-list-ul"></i>
                <span data-i18n="toolbar.bullets">Madde işaretli</span>
              </button>
              <button
                class="format-btn"
                id="insertNumberedList"
                data-i18n-title="titles.numberedList"
              >
                <i class="fas fa-list-ol"></i>
                <span data-i18n="toolbar.numbered">Numaralı</span>
              </button>
            </div>
          </div>
          <button class="format-btn" id="insertChecklist" data-i18n-title="titles.taskList">
            <i class="fas fa-square-check"></i>
          </button>
        </div>

        <div class="format-group">
          <button class="format-btn" id="browseImageBtn" data-i18n-title="toolbar.image">
            <i class="fas fa-image"></i>
          </button>
          <input id="browseImageInput" class="hidden" type="file" accept="image/*" />
          <button class="format-btn" id="addNoteFileBtn" data-i18n-title="noteFiles.add">
            <i class="fas fa-paperclip"></i>
          </button>
          <button class="format-btn" id="insertLinkBtn" data-i18n-title="titles.link">
            <i class="fas fa-link"></i>
          </button>
          <div class="toolbar-menu" id="insertMenu">
            <button
              type="button"
              class="format-btn toolbar-menu-trigger"
              data-i18n-title="toolbar.insert"
              aria-haspopup="true"
              aria-expanded="false"
            >
              <i class="fas fa-plus"></i>
              <span class="toolbar-word" data-i18n="toolbar.insert">Ekle</span>
              <i class="fas fa-chevron-down toolbar-caret"></i>
            </button>
            <div class="toolbar-popover menu toolbar-popover-list hidden">
              <button class="format-btn" id="insertQuoteBtn" data-i18n-title="toolbar.quote">
                <i class="fas fa-quote-right"></i>
                <span data-i18n="toolbar.quote">Alıntı</span>
              </button>
              <button class="format-btn" id="insertHandNoteBtn" data-i18n-title="toolbar.handNote">
                <i class="fas fa-pen-nib"></i>
                <span data-i18n="toolbar.handNote">Kenar notu</span>
              </button>
              <button class="format-btn" id="handTextBtn" data-i18n-title="toolbar.handText">
                <i class="fas fa-signature"></i>
                <span data-i18n="toolbar.handText">El yazısı</span>
              </button>
              <button class="format-btn" id="handMarkBtn" data-i18n-title="toolbar.handMark">
                <i class="fas fa-highlighter"></i>
                <span data-i18n="toolbar.handMark">Fosforlu kalem</span>
              </button>
              <button class="format-btn" id="handNumberBtn" data-i18n-title="toolbar.handNumber">
                <i class="fas fa-1"></i>
                <span data-i18n="toolbar.handNumber">Numaralı başlık</span>
              </button>
              <button class="format-btn" id="insertDividerBtn" data-i18n-title="toolbar.divider">
                <i class="fas fa-minus"></i>
                <span data-i18n="toolbar.divider">Ayırıcı çizgi</span>
              </button>
              <button class="format-btn" id="insertTableBtn" data-i18n-title="toolbar.table">
                <i class="fas fa-table"></i>
                <span data-i18n="toolbar.table">Tablo</span>
              </button>
              <button
                class="format-btn"
                id="insertCodeBlockBtn"
                data-i18n-title="toolbar.codeBlock"
              >
                <i class="fas fa-laptop-code"></i>
                <span data-i18n="toolbar.codeBlock">Kod bloğu</span>
              </button>
              <button class="format-btn" id="insertDate" data-i18n-title="toolbar.date">
                <i class="fas fa-calendar-plus"></i>
                <span data-i18n="toolbar.date">Tarih</span>
              </button>
              <button class="format-btn" id="insertTime" data-i18n-title="toolbar.time">
                <i class="fas fa-clock"></i>
                <span data-i18n="toolbar.time">Saat</span>
              </button>
            </div>
          </div>
        </div>
      </div>
      <div class="page-actions editor-actions">
        <div class="editor-view-tools">
          <!-- Back to reading the note (it is saved as it is written; Escape does the same) -->
          <button class="format-btn" id="readViewBtn" data-i18n-title="titles.readView">
            <i class="fas fa-book-open"></i>
          </button>
          <button
            class="format-btn"
            id="toggleMarkdownBtn"
            data-i18n-title="titles.markdownPreview"
          >
            <i class="fas fa-file-code"></i>
          </button>
          <button class="format-btn" id="focusModeBtn" data-i18n-title="titles.focusMode">
            <i class="fas fa-expand"></i>
          </button>
        </div>
      </div>
    </div>

    <div class="page-header editor-header">
      <div class="page-heading">
        <input
          type="text"
          id="noteTitle"
          data-i18n-placeholder="placeholders.noteTitle"
          placeholder="Not başlığı..."
          class="page-title note-title-input"
        />
        <div class="page-meta note-meta">
          <span id="noteDate"></span>
        </div>
        <div class="note-props" id="noteProps">
          <button type="button" class="prop-chip" id="moodChip" data-pop="mood"></button>
          <button type="button" class="prop-chip" id="weatherChip" data-pop="weather"></button>
          <span class="prop-sep" aria-hidden="true"></span>
          <div id="tagsList" class="tags-list"></div>
          <input
            type="text"
            id="tagInput"
            class="prop-tag-input hidden"
            data-i18n-placeholder="placeholders.addTag"
            placeholder="Etiket ekle..."
          />
          <button type="button" class="prop-chip is-empty" id="addTagChip">
            <i class="fas fa-plus"></i><span data-i18n="props.tag">Etiket</span>
          </button>
          <span class="prop-sep" aria-hidden="true"></span>
          <button type="button" class="prop-chip" id="reminderChip" data-pop="reminder"></button>
        </div>
      </div>
    </div>

    <div class="editor-content">
      <div class="note-content">
        <textarea
          id="markdownEditor"
          class="markdown-editor hidden"
          data-i18n-placeholder="placeholders.markdown"
        ></textarea>
        <div
          id="noteContentEditable"
          class="rich-editor"
          contenteditable="true"
          data-i18n-placeholder="placeholders.noteContent"
        ></div>
        <div id="markdownPreview" class="markdown-preview hidden" aria-hidden="true"></div>
      </div>

      <!-- The note's properties (mood, weather, reminders) open in a small window under their chip
           in the row under the title -->
      <div class="props-popover menu hidden" id="moodPopover" data-pop="mood">
        <div class="props-pop-title" data-i18n="sections.mood">Ruh Hali</div>
        <div class="mood-selector">
          <button class="mood-btn" data-mood="happy" data-i18n-title="titles.happy">
            <i class="fas fa-face-smile" aria-hidden="true"></i>
          </button>
          <button class="mood-btn" data-mood="sad" data-i18n-title="titles.sad">
            <i class="fas fa-face-sad-tear" aria-hidden="true"></i>
          </button>
          <button class="mood-btn" data-mood="angry" data-i18n-title="titles.angry">
            <i class="fas fa-face-angry" aria-hidden="true"></i>
          </button>
          <button class="mood-btn" data-mood="tired" data-i18n-title="titles.tired">
            <i class="fas fa-face-tired" aria-hidden="true"></i>
          </button>
          <button class="mood-btn" data-mood="inLove" data-i18n-title="titles.inLove">
            <i class="fas fa-face-grin-hearts" aria-hidden="true"></i>
          </button>
          <button class="mood-btn" data-mood="thoughtful" data-i18n-title="titles.thoughtful">
            <i class="fas fa-face-meh" aria-hidden="true"></i>
          </button>
          <button class="mood-btn" data-mood="cool" data-i18n-title="titles.cool">
            <i class="fas fa-face-smile-wink" aria-hidden="true"></i>
          </button>
          <button class="mood-btn" data-mood="bored" data-i18n-title="titles.bored">
            <i class="fas fa-face-rolling-eyes" aria-hidden="true"></i>
          </button>
        </div>
      </div>
      <div class="props-popover menu hidden" id="weatherPopover" data-pop="weather">
        <div class="props-pop-title" data-i18n="sections.weather">Hava Durumu</div>
        <div class="weather-selector">
          <button class="weather-btn" data-weather="sunny" data-i18n-title="titles.sunny">
            <i class="fas fa-sun" aria-hidden="true"></i>
          </button>
          <button
            class="weather-btn"
            data-weather="partlyCloudy"
            data-i18n-title="titles.partlyCloudy"
          >
            <i class="fas fa-cloud-sun" aria-hidden="true"></i>
          </button>
          <button class="weather-btn" data-weather="cloudy" data-i18n-title="titles.cloudy">
            <i class="fas fa-cloud" aria-hidden="true"></i>
          </button>
          <button class="weather-btn" data-weather="rainy" data-i18n-title="titles.rainy">
            <i class="fas fa-cloud-rain" aria-hidden="true"></i>
          </button>
          <button class="weather-btn" data-weather="stormy" data-i18n-title="titles.stormy">
            <i class="fas fa-cloud-bolt" aria-hidden="true"></i>
          </button>
          <button class="weather-btn" data-weather="snowy" data-i18n-title="titles.snowy">
            <i class="fas fa-snowflake" aria-hidden="true"></i>
          </button>
        </div>
      </div>
      <div
        class="props-popover menu reminder-popover hidden"
        id="reminderPopover"
        data-pop="reminder"
      >
        <div class="rem-head">
          <span class="rem-head-icon"><i class="fas fa-bell"></i></span>
          <span class="rem-head-title" data-i18n="sections.reminder">Hatırlatma</span>
          <button
            type="button"
            class="btn-icon btn-icon-xs rem-close"
            data-i18n-title="buttons.close"
            title="Kapat"
          >
            <i class="fas fa-times"></i>
          </button>
        </div>
        <div id="noteRemindersList" class="note-reminders-list"></div>
        <div class="rem-summary" id="reminderSummary">
          <div class="rem-summary-main"></div>
          <div class="rem-summary-sub"></div>
        </div>
        <div class="rem-quick">
          <button
            type="button"
            class="rem-quick-btn"
            data-quick="evening"
            data-i18n="reminder.evening"
          >
            Bu akşam
          </button>
          <button
            type="button"
            class="rem-quick-btn"
            data-quick="tomorrow"
            data-i18n="reminder.tomorrowMorning"
          >
            Yarın sabah
          </button>
          <button
            type="button"
            class="rem-quick-btn"
            data-quick="nextWeek"
            data-i18n="reminder.nextWeek"
          >
            Haftaya
          </button>
        </div>
        <div class="rem-label" data-i18n="reminder.when">Zaman</div>
        <div class="rem-rows">
          <button
            type="button"
            id="reminderDateBtn"
            class="reminder-when-btn"
            aria-haspopup="dialog"
            aria-expanded="false"
          >
            <i class="fas fa-calendar-day"></i>
            <span class="rem-row-label" data-i18n="reminder.date">Tarih</span>
            <span id="reminderDateText" class="reminder-when-text"></span>
            <i class="fas fa-chevron-right rem-chev"></i>
          </button>
          <button
            type="button"
            id="reminderTimeBtn"
            class="reminder-when-btn"
            aria-haspopup="dialog"
            aria-expanded="false"
          >
            <i class="fas fa-clock"></i>
            <span class="rem-row-label" data-i18n="reminder.time">Saat</span>
            <span id="reminderTimeText" class="reminder-when-text"></span>
            <i class="fas fa-chevron-right rem-chev"></i>
          </button>
        </div>
        <input type="hidden" id="reminderDatetime" class="reminder-datetime-input" />
        <div class="rem-label" data-i18n="reminder.repeat">Tekrar</div>
        <div
          id="reminderRepeat"
          class="segmented reminder-repeat-options"
          role="radiogroup"
          data-i18n-aria-label="reminder.recurrence"
          aria-label="Tekrarlama"
        >
          <button
            type="button"
            class="segment"
            role="radio"
            data-value="none"
            data-i18n="reminder.none"
          >
            Yok
          </button>
          <button
            type="button"
            class="segment"
            role="radio"
            data-value="daily"
            data-i18n="reminder.daily"
          >
            Günlük
          </button>
          <button
            type="button"
            class="segment"
            role="radio"
            data-value="weekly"
            data-i18n="reminder.weekly"
          >
            Haftalık
          </button>
          <button
            type="button"
            class="segment"
            role="radio"
            data-value="monthly"
            data-i18n="reminder.monthly"
          >
            Aylık
          </button>
        </div>
        <select id="reminderRecurrence" hidden aria-hidden="true" tabindex="-1">
          <option value="none">none</option>
          <option value="daily">daily</option>
          <option value="weekly">weekly</option>
          <option value="monthly">monthly</option>
        </select>
        <div id="reminderWeekdays" class="reminder-weekdays hidden" aria-hidden="true">
          <div
            class="weekday-list"
            role="group"
            data-i18n-aria-label="reminder.days"
            aria-label="Günler"
          >
            <label class="weekday-pill"
              ><input type="checkbox" value="1" class="weekday-checkbox" />
              <span data-i18n="reminder.mon">Pzt</span></label
            >
            <label class="weekday-pill"
              ><input type="checkbox" value="2" class="weekday-checkbox" />
              <span data-i18n="reminder.tue">Sal</span></label
            >
            <label class="weekday-pill"
              ><input type="checkbox" value="3" class="weekday-checkbox" />
              <span data-i18n="reminder.wed">Çar</span></label
            >
            <label class="weekday-pill"
              ><input type="checkbox" value="4" class="weekday-checkbox" />
              <span data-i18n="reminder.thu">Per</span></label
            >
            <label class="weekday-pill"
              ><input type="checkbox" value="5" class="weekday-checkbox" />
              <span data-i18n="reminder.fri">Cum</span></label
            >
            <label class="weekday-pill"
              ><input type="checkbox" value="6" class="weekday-checkbox" />
              <span data-i18n="reminder.sat">Cmt</span></label
            >
            <label class="weekday-pill"
              ><input type="checkbox" value="0" class="weekday-checkbox" />
              <span data-i18n="reminder.sun">Paz</span></label
            >
          </div>
        </div>
        <div class="rem-foot">
          <button id="setReminderBtn" class="btn-primary btn-small reminder-add">
            <i class="fas fa-check"></i> <span data-i18n="reminder.add">Hatırlatma kur</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Files attached to the note -->
    <div id="editorFiles" class="backlinks note-files hidden">
      <span class="backlinks-label">
        <i class="fas fa-paperclip"></i>
        <span data-i18n="noteFiles.label">Ekler:</span>
        <small class="note-files-size"></small>
      </span>
      <div class="backlinks-list note-files-list"></div>
    </div>
  </div>
`;
