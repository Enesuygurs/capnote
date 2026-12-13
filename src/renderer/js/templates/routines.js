// The routine's form: its name, its icon and color, its rhythm and time, and its notification

export const ROUTINE_DIALOG = /* HTML */ `
  <div id="routineModal" class="modal hidden">
    <div class="modal-content routine-modal">
      <div class="modal-header">
        <div class="modal-title">
          <h3 id="routineModalTitle" data-i18n="routines.new">Yeni rutin</h3>
        </div>
        <button class="modal-close" id="closeRoutineModal">
          <i class="fas fa-times"></i>
        </button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label for="routineNameInput" data-i18n="routines.name">Ad</label>
          <input
            type="text"
            id="routineNameInput"
            class="form-input"
            maxlength="80"
            data-i18n-placeholder="routines.namePlaceholder"
            placeholder="Örneğin: Sabah yürüyüşü"
          />
        </div>
        <div class="form-group">
          <span class="form-label" data-i18n="routines.look">Görünüm</span>
          <div id="routineIconGrid" class="routine-icon-grid" role="radiogroup"></div>
          <div id="routineToneRow" class="routine-tone-row" role="radiogroup"></div>
        </div>
        <div class="form-group">
          <span class="form-label" data-i18n="routines.rhythmLabel">Sıklık</span>
          <div id="routineKind" class="segmented" role="radiogroup">
            <button
              type="button"
              class="segment"
              role="radio"
              data-value="daily"
              data-i18n="routines.kind.daily"
            >
              Günlük
            </button>
            <button
              type="button"
              class="segment"
              role="radio"
              data-value="weekly"
              data-i18n="routines.kind.weekly"
            >
              Haftalık
            </button>
            <button
              type="button"
              class="segment"
              role="radio"
              data-value="monthly"
              data-i18n="routines.kind.monthly"
            >
              Aylık
            </button>
            <button
              type="button"
              class="segment"
              role="radio"
              data-value="custom"
              data-i18n="routines.kind.custom"
            >
              Özel
            </button>
          </div>
          <div id="routineWeekdays" class="weekday-list routine-weekdays hidden" role="group">
            <label class="weekday-pill"
              ><input type="checkbox" value="1" /><span data-i18n="reminder.mon">Pzt</span></label
            >
            <label class="weekday-pill"
              ><input type="checkbox" value="2" /><span data-i18n="reminder.tue">Sal</span></label
            >
            <label class="weekday-pill"
              ><input type="checkbox" value="3" /><span data-i18n="reminder.wed">Çar</span></label
            >
            <label class="weekday-pill"
              ><input type="checkbox" value="4" /><span data-i18n="reminder.thu">Per</span></label
            >
            <label class="weekday-pill"
              ><input type="checkbox" value="5" /><span data-i18n="reminder.fri">Cum</span></label
            >
            <label class="weekday-pill"
              ><input type="checkbox" value="6" /><span data-i18n="reminder.sat">Cmt</span></label
            >
            <label class="weekday-pill"
              ><input type="checkbox" value="0" /><span data-i18n="reminder.sun">Paz</span></label
            >
          </div>
          <div id="routineMonthRow" class="routine-inline hidden">
            <span data-i18n="routines.monthDayLabel">Ayın şu günü:</span>
            <select id="routineMonthDay" class="select-small">
              ${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('')}
              <option value="0" data-i18n="routines.lastDay">Son gün</option>
            </select>
          </div>
          <div id="routineCustomRow" class="routine-inline hidden">
            <span data-i18n="routines.every">Her</span>
            <span class="routine-stepper">
              <button type="button" class="routine-step" data-step="-1" aria-label="-">
                <i class="fas fa-minus"></i>
              </button>
              <input
                type="number"
                id="routineEvery"
                class="form-input routine-every"
                min="1"
                max="999"
                value="2"
              />
              <button type="button" class="routine-step" data-step="1" aria-label="+">
                <i class="fas fa-plus"></i>
              </button>
            </span>
            <select id="routineUnit" class="select-small">
              <option value="days" data-i18n="routines.unitDays">günde bir</option>
              <option value="hours" data-i18n="routines.unitHours">saatte bir</option>
            </select>
          </div>
        </div>
        <div class="form-group routine-inline">
          <label for="routineHour" id="routineTimeLabel" data-i18n="routines.time">Saat</label>
          <span class="routine-clock">
            <select id="routineHour" class="select-small">
              ${Array.from({ length: 24 }, (_, i) => `<option value="${String(i).padStart(2, '0')}">${String(i).padStart(2, '0')}</option>`).join('')}
            </select>
            <span class="routine-clock-sep">:</span>
            <select id="routineMinute" class="select-small">
              ${Array.from({ length: 12 }, (_, i) => `<option value="${String(i * 5).padStart(2, '0')}">${String(i * 5).padStart(2, '0')}</option>`).join('')}
            </select>
          </span>
        </div>
        <div class="routine-switch-row">
          <span data-i18n="routines.notify">Zamanı geldiğinde bildir</span>
          <label class="toggle-switch">
            <input type="checkbox" id="routineNotify" checked />
            <span class="toggle-slider"></span>
          </label>
        </div>
        <div class="routine-switch-row hidden" id="routinePausedRow">
          <span data-i18n="routines.pause">Duraklat</span>
          <label class="toggle-switch">
            <input type="checkbox" id="routinePaused" />
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>
      <div class="modal-footer">
        <button
          id="deleteRoutineBtn"
          class="btn btn-outline btn-danger routine-delete hidden"
          data-i18n="routines.delete"
        >
          Sil
        </button>
        <button id="cancelRoutineBtn" class="btn btn-secondary" data-i18n="buttons.cancel">
          İptal
        </button>
        <button id="saveRoutineBtn" class="btn btn-primary" data-i18n="buttons.save">Kaydet</button>
      </div>
    </div>
  </div>
`;
