'use strict';

// 日期按设备上的公历日使用；朔日、节气按北京时间记日。只用 UTC 计算日差，避免夏令时误差。
const XQCalendar = (() => {
  const table = window.XQ_CALENDAR;
  const firstYear = 1900, lastYear = 2100;
  const stems = '甲乙丙丁戊己庚辛壬癸';
  const animals = '鼠牛虎兔龙蛇马羊猴鸡狗猪';
  const animalsEn = 'Rat Ox Tiger Rabbit Dragon Snake Horse Goat Monkey Rooster Dog Pig'.split(' ');
  const months = '正 二 三 四 五 六 七 八 九 十 冬 腊'.split(' ');
  const monthsEn = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const weekdays = '日一二三四五六';
  const weekdaysEn = 'Sun Mon Tue Wed Thu Fri Sat'.split(' ');
  const terms = '小寒 大寒 立春 雨水 惊蛰 春分 清明 谷雨 立夏 小满 芒种 夏至 小暑 大暑 立秋 处暑 白露 秋分 寒露 霜降 立冬 小雪 大雪 冬至'.split(' ');
  const termsEn = ['Minor Cold','Major Cold','Start of Spring','Rain Water','Awakening of Insects','Spring Equinox','Qingming','Grain Rain','Start of Summer','Grain Buds','Grain in Ear','Summer Solstice','Minor Heat','Major Heat','Start of Autumn','End of Heat','White Dew','Autumn Equinox','Cold Dew','Frost Descent','Start of Winter','Minor Snow','Major Snow','Winter Solstice'];
  const solarFestivals = {
    101: ['元旦', 'New Year'], 214: ['情人节', 'Valentine’s Day'], 308: ['妇女节', 'Women’s Day'],
    312: ['植树节', 'Arbor Day'], 501: ['劳动节', 'Labour Day'], 504: ['青年节', 'Youth Day'],
    601: ['儿童节', 'Children’s Day'], 701: ['建党节', 'CPC Day'], 801: ['建军节', 'Army Day'],
    910: ['教师节', 'Teachers’ Day'], 1001: ['国庆节', 'National Day'], 1225: ['圣诞节', 'Christmas']
  };
  const lunarFestivals = {
    101: ['春节', 'Lunar New Year'], 115: ['元宵节', 'Lantern Festival'], 202: ['龙抬头', 'Dragon Heads-raising Day'],
    505: ['端午节', 'Dragon Boat Festival'], 707: ['七夕', 'Qixi'], 715: ['中元节', 'Ghost Festival'],
    815: ['中秋节', 'Mid-Autumn Festival'], 909: ['重阳节', 'Double Ninth Festival'], 1208: ['腊八节', 'Laba Festival']
  };

  const serial = date => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
  const atDay = (y, m, d) => new Date(y, m, d, 12);
  const shift = (date, n) => atDay(date.getFullYear(), date.getMonth(), date.getDate() + n);
  const inRange = date => date.getFullYear() >= firstYear && date.getFullYear() <= lastYear;
  const cycle = n => stems[(n % 10 + 10) % 10] + shichen[(n % 12 + 12) % 12];
  const pad = n => String(n).padStart(2, '0');
  const shortDate = date => `${pad(date.getMonth() + 1)}.${pad(date.getDate())}`;
  const weekday = date => lang === 'zh' ? `周${weekdays[date.getDay()]}` : weekdaysEn[date.getDay()];

  function lunarParts(date) {
    if (!inRange(date)) return null;
    let year = date.getFullYear();
    const ordinal = serial(date);
    if (ordinal < serial(atDay(year, 0, 1)) + table[year][0]) year--;
    // 表格开头 30 天恰好是上一农历年的腊月。
    let month = year === 1899 ? 12 : 1;
    const [offset, lengths] = year === 1899 ? [365, [30]] : table[year];
    let remaining = ordinal - serial(atDay(year, 0, 1)) - offset;
    for (const length of lengths) {
      const size = Math.abs(length);
      const leap = length < 0;
      if (leap) month--;
      if (remaining < size) {
        const ganzhi = cycle(year - 4);
        const monthText = (leap ? '闰' : '') + months[month - 1] + '月';
        return { year, month, day: remaining + 1, size, leap, monthText, ganzhi, stem: ganzhi[0], branch: ganzhi[1] };
      }
      remaining -= size;
      month++;
    }
  }

  function observances(date, lunar) {
    const [, , dates] = table[date.getFullYear()];
    const i = date.getMonth() * 2, d = date.getDate();
    const term = d === dates[i] ? i : d === dates[i + 1] ? i + 1 : -1;
    const solar = solarFestivals[(date.getMonth() + 1) * 100 + d];
    const eve = lunar.month === 12 && lunar.day === lunar.size;
    const festival = eve ? ['除夕', 'Lunar New Year’s Eve'] : !lunar.leap && lunarFestivals[lunar.month * 100 + lunar.day];
    return { term, festivals: [festival, solar].filter(Boolean) };
  }

  // 只比较 09:00 到 23:00 之间的七个完整时辰。用生体、比和优先，再看月令和时支。
  const weight = { '用生体': 4, '比和': 3, '体克用': 1, '体生用': -2, '用克体': -4 };
  const firstSlot = 5, lastSlot = 11;
  function pickHour(date, lunar, startIndex) {
    const month = branchElements[shichen.indexOf(getJieqiMonthBranch(date))];
    let best = null;
    for (let index = startIndex; index <= lastSlot; index++) {
      const hour = index * 2 - 1;
      const { upper, lower, moving } = timeCast(lunar, index + 1);
      const { ti, yong } = bodyAndUse(upper, lower, moving);
      const relation = rel(ti.wx, yong.wx);
      const season = rel(ti.wx, month);
      const hourRel = rel(ti.wx, branchElements[index]);
      const score = weight[relation] * 3 + weight[season] * 2 + weight[hourRel];
      if (!best || score > best.score) best = { index, hour, score, upper, lower, relation, season };
    }
    return best;
  }

  let today, todayStart, selected, dialog;
  let week = [], grid = [];
  // 以今天为起点划分七日段；跨月、跨年也比较完整的七天，保证预览和月历标记一致。
  function plan(start, count) {
    const offset = serial(start) - serial(today);
    const first = offset < 0 ? offset : Math.floor(offset / 7) * 7;
    const end = Math.max(0, offset + count);
    const limit = end ? Math.ceil(end / 7) * 7 : offset + count;
    const days = [];
    let candidates = [];
    for (let i = first; i < limit; i++) {
      const date = shift(today, i);
      let day = null;
      if (inRange(date)) {
        const lunar = lunarParts(date);
        const slot = pickHour(date, lunar, i === 0 ? todayStart : firstSlot);
        day = { date, lunar, slot, today: i === 0, ...observances(date, lunar) };
        if (i >= 0 && slot) candidates.push(day);
      }
      if (i >= offset && i < offset + count) days.push(day);
      if (i >= 0 && i % 7 === 6) {
        candidates.sort((a, b) => b.slot.score - a.slot.score);
        candidates.slice(0, 2).forEach((item, rank) => { item.rank = rank + 1; });
        candidates = [];
      }
    }
    return days;
  }

  const termName = day => (lang === 'zh' ? terms : termsEn)[day.term];
  const festNames = day => day.festivals.map(pair => pair[lang === 'zh' ? 0 : 1]);
  function lunarLabel(lunar, compact = false) {
    if (lang === 'zh') return compact ? (lunar.day === 1 ? lunar.monthText : lunarDayName(lunar.day)) : lunar.monthText + lunarDayName(lunar.day);
    return (lunar.leap ? (compact ? 'L' : 'Leap ') : '') + `${lunar.month}/${lunar.day}`;
  }
  function dateLabel(day) {
    const { date, lunar } = day;
    const label = lang === 'zh' ? `${date.getMonth() + 1}月${date.getDate()}日 ${weekday(date)}，农历${lunarLabel(lunar)}`
      : `${weekday(date)}, ${monthsEn[date.getMonth()]} ${date.getDate()}, lunar ${lunarLabel(lunar)}`;
    return [date.getFullYear(), label, termName(day), ...festNames(day), day.rank && t('drawPick')].filter(Boolean).join(' · ');
  }

  function dayButton(day, index, compact) {
    if (!day) return '<span></span>';
    const { date, lunar, rank } = day;
    const outside = !compact && date.getMonth() !== selected.getMonth();
    const active = compact ? rank === 1 : serial(date) === serial(selected);
    const classes = ['cal-day', rank && 'is-pick', outside && 'is-outside', active && 'is-active'].filter(Boolean).join(' ');
    const current = day.today ? ' aria-current="date"' : '';
    const attrs = compact ? 'aria-haspopup="dialog"' : `tabindex="${active ? 0 : -1}" aria-pressed="${active}"`;
    const label = dateLabel(day);
    const mark = rank ? '<i class="cal-star" aria-hidden="true">✦</i>' : '';
    let text = `<small>${day.today ? t('calToday') : weekday(date)}</small><b>${date.getDate()}</b>`;
    if (!compact) {
      const special = day.term !== -1 ? 'term' : day.festivals.length ? 'fest' : '';
      const sub = termName(day) || festNames(day)[0] || lunarLabel(lunar, true);
      text = `<b>${date.getDate()}</b><small class="${special}">${sub}</small>`;
    }
    return `<button type="button" class="${classes}" data-index="${index}" ${attrs}${current} title="${label}" aria-label="${label}">${text}${mark}</button>`;
  }

  function renderWeek() {
    week = plan(today, 7).filter(Boolean);
    const pick = week.find(day => day.rank === 1);
    $('#weekRange').textContent = `${shortDate(today)} – ${shortDate(week[week.length - 1].date)}`;
    $('#weekDays').innerHTML = week.map((day, index) => dayButton(day, index, true)).join('');
    $('.week-summary').hidden = !pick;
    if (pick) {
      const d = pick.date;
      const name = lang === 'zh' ? `${d.getMonth() + 1}月${d.getDate()}日` : `${monthsEn[d.getMonth()]} ${d.getDate()}`;
      $('#weekPick').textContent = `${name} · ${hourRanges[pick.slot.index]}`;
    }
  }

  function renderDetail(day) {
    const { date, lunar, slot, rank } = day;
    const zh = lang === 'zh', y = date.getFullYear(), m = date.getMonth();
    const animal = (zh ? animals : animalsEn)[shichen.indexOf(lunar.branch)];
    const yearLabel = zh ? `农历 ${lunar.ganzhi}${animal}年 · ${lunarLabel(lunar)}` : `Lunar ${lunarLabel(lunar)} · ${lunar.ganzhi} · ${animal}`;
    // 月柱按节令交月、立春换年；年生肖按正月初一换年。2000-01-07 为甲子日。
    const solarYear = m === 0 || (m === 1 && date.getDate() < table[y][2][2]) ? y - 1 : y;
    const monthIndex = (shichen.indexOf(getJieqiMonthBranch(date)) + 10) % 12;
    const monthGz = cycle((solarYear - 4) * 12 + 2 + monthIndex);
    const dayGz = cycle(serial(date) - serial(atDay(2000, 0, 7)));
    const monthLabel = zh ? `${y}年${m + 1}月` : `${monthsEn[m]} ${y}`;
    const tags = [termName(day), ...festNames(day)].filter(Boolean).map(name => `<span>${name}</span>`).join('');
    $('#dayInfo').innerHTML = `<div class="cal-detail-date"><strong>${pad(date.getDate())}</strong><span>${monthLabel}<br>${weekday(date)}${day.today ? ' · ' + t('calToday') : ''}</span></div>
      <h3>${yearLabel}</h3><p>${zh ? `${monthGz}月 · ${dayGz}日` : `Month ${monthGz} · Day ${dayGz}`}</p>
      ${tags ? `<div class="cal-tags">${tags}</div>` : ''}`;
    const label = rank ? `<i class="cal-star" aria-hidden="true">✦</i> ${t('drawPick')}` : (zh ? '取象参考' : 'Time reference');
    $('#drawInfo').innerHTML = slot ? `<span>${label} · ${branchName(shichen[slot.index])}${zh ? '时' : ''}</span>
      <strong>${hourRanges[slot.index]}</strong>
      <p>${hexName(slot.upper, slot.lower)} · ${relationName(slot.relation)}</p>
      <p>${zh ? '月令' : 'Season: '}${relationName(slot.season)}</p>`
      : `<p>${zh ? '今天的参考时段已过，请选择其他日期。' : 'Today’s time windows have passed. Select another date.'}</p>`;
    $('#useCalendarDay').disabled = !slot;
  }

  function renderMonth(focusDay = false) {
    const y = selected.getFullYear(), m = selected.getMonth();
    const start = atDay(y, m, 1);
    const monday = shift(start, -(start.getDay() + 6) % 7);
    $('#calYear').value = y;
    $('#calMonth').value = m;
    $('#prevMonth').disabled = y === firstYear && m === 0;
    $('#nextMonth').disabled = y === lastYear && m === 11;
    grid = plan(monday, 42);
    $('#calDays').setAttribute('aria-label', lang === 'zh' ? `${y}年${m + 1}月` : `${monthsEn[m]} ${y}`);
    $('#calDays').innerHTML = grid.map((day, index) => dayButton(day, index, false)).join('');
    renderDetail(grid.find(day => day && serial(day.date) === serial(selected)));
    if (focusDay) $('#calDays .is-active').focus({ preventScroll: true });
  }

  function select(date, focus = false) {
    if (!inRange(date)) return;
    selected = date;
    renderMonth(focus);
  }
  function changeMonth(y, m, focus = false) {
    const last = atDay(y, m + 1, 0).getDate();
    select(atDay(y, m, Math.min(last, selected.getDate())), focus);
  }
  function open(date) {
    updateClock();
    select(date || selected || today);
    dialog.showModal();
    dialog.scrollTop = 0;
    $('#calDays .is-active').focus({ preventScroll: true });
  }
  function apply(day) {
    if (!day?.slot) return;
    const date = new Date(day.date);
    date.setHours(day.slot.hour, 0, 0, 0);
    if (dialog.open) dialog.close();
    applyCalendarTime(date);
  }

  function updateClock(force = false) {
    const now = new Date();
    const next = atDay(now.getFullYear(), now.getMonth(), now.getDate());
    const elapsed = now.getHours() * 60 + now.getMinutes();
    const dayChanged = !today || serial(next) !== serial(today);
    // 第 i 个时支从 (2i - 1) 点开始，已过开始时间的窗口不再推荐。
    const nextStart = Math.max(firstSlot, Math.ceil((elapsed + 60) / 120));
    if (!force && !dayChanged && nextStart === todayStart) return;
    if (dayChanged && !dialog.open) selected = null;
    today = next;
    todayStart = nextStart;
    $('#drawWeek').hidden = $('#calToday').disabled = !inRange(today);
    if (inRange(today)) renderWeek();
    else if (!selected) selected = today.getFullYear() < firstYear ? atDay(firstYear, 0, 1) : atDay(lastYear, 11, 31);
    if (dialog.open) renderMonth($('#calDays').contains(document.activeElement));
  }
  function refresh() {
    $('#calYear').innerHTML = Array.from({ length: lastYear - firstYear + 1 }, (_, i) =>
      `<option value="${firstYear + i}">${firstYear + i}${lang === 'zh' ? '年' : ''}</option>`).join('');
    $('#calMonth').innerHTML = monthsEn.map((name, m) => `<option value="${m}">${lang === 'zh' ? `${m + 1}月` : name}</option>`).join('');
    $('#calWeekdays').innerHTML = [1,2,3,4,5,6,0].map(i => `<span>${lang === 'zh' ? weekdays[i] : weekdaysEn[i]}</span>`).join('');
    updateClock(true);
  }
  function init() {
    dialog = $('#almanac');
    $('#navCalendar').addEventListener('click', () => open());
    $('#expandCalendar').addEventListener('click', () => open());
    $('#closeCalendar').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    $('#weekDays').addEventListener('click', event => {
      const button = event.target.closest('button');
      if (button) open(week[button.dataset.index].date);
    });
    $('#useWeekPick').addEventListener('click', () => apply(week.find(day => day.rank === 1)));
    $('#useCalendarDay').addEventListener('click', () => apply(grid.find(day => day && serial(day.date) === serial(selected))));
    $('#calToday').addEventListener('click', () => select(today));
    $('#prevMonth').addEventListener('click', () => changeMonth(selected.getFullYear(), selected.getMonth() - 1));
    $('#nextMonth').addEventListener('click', () => changeMonth(selected.getFullYear(), selected.getMonth() + 1));
    for (const selector of ['#calYear', '#calMonth']) {
      $(selector).addEventListener('change', () => changeMonth(+$('#calYear').value, +$('#calMonth').value));
    }
    $('#calDays').addEventListener('click', event => {
      const button = event.target.closest('button');
      if (button) select(grid[button.dataset.index].date, true);
    });
    $('#calDays').addEventListener('keydown', event => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
      if (step) select(shift(selected, step), true);
      else if (event.key === 'PageUp' || event.key === 'PageDown') {
        changeMonth(selected.getFullYear(), selected.getMonth() + (event.key === 'PageUp' ? -1 : 1), true);
      } else return;
      event.preventDefault();
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) updateClock(); });
    setInterval(() => { if (!document.hidden) updateClock(); }, 60000);
  }
  return { init, refresh, open, lunarParts };
})();
