"""生成网页离线历表。仅重建时需要 pip install lunar-python==1.4.8。"""
import json
from datetime import date, timedelta
from pathlib import Path

from lunar_python import LunarYear, Solar


TARGET = Path(__file__).resolve().parents[1] / 'data' / 'calendar.js'


def build():
    lines = [
        '// 由 tools/build-calendar.py 用 lunar-python 1.4.8 计算。按北京时间记日。',
        '// 每行：农历正月初一距公历元旦天数、各月天数（负数为闰月）、公历各月两节气的日号。',
        'window.XQ_CALENDAR = {'
    ]
    # 1900-01-01 是己亥年腊月初一。
    next_day = date(1900, 1, 31)
    for year in range(1900, 2101):
        offset = (next_day - date(year, 1, 1)).days
        months = []
        for month in LunarYear.fromYear(year).getMonths():
            if month.getYear() != year:
                continue
            start = Solar.fromJulianDay(month.getFirstJulianDay()).toYmd()
            assert start == next_day.isoformat(), (year, start, next_day)
            count = month.getDayCount()
            assert count in (29, 30)
            months.append(-count if month.getMonth() < 0 else count)
            next_day += timedelta(days=count)
        assert 12 <= len(months) <= 13
        table = Solar.fromYmd(year, 6, 1).getLunar().getJieQiTable()
        terms = sorted((s.getMonth(), s.getDay()) for s in table.values() if s.getYear() == year)
        assert [m for m, _ in terms] == [i // 2 + 1 for i in range(24)]
        row = [offset, months, [d for _, d in terms]]
        lines.append(f'  {year}: ' + json.dumps(row, separators=(',', ':')) + ',')
    lines.append('};')
    TARGET.write_text('\n'.join(lines) + '\n', encoding='utf-8')


if __name__ == '__main__':
    build()
