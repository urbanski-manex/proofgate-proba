"""Dwa obliczenia kontrolne. Ostatnie wyrażenie zwraca wynik jako JSON."""

import json
import math

import pandas as pd
import statsmodels.api as sm
import statsmodels.formula.api as smf


def check(name, value, expected, rel_tol=1e-9):
    value = float(value)
    ok = math.isclose(value, expected, rel_tol=rel_tol)
    return {"name": name, "value": value, "expected": expected, "ok": ok}


def longley():
    """Regresja Longley, wartości certyfikowane NIST StRD.

    https://itl.nist.gov/div898/strd/lls/data/LINKS/v-Longley.shtml
    """
    data = sm.datasets.longley.load_pandas().data
    columns = ["GNPDEFL", "GNP", "UNEMP", "ARMED", "POP", "YEAR"]
    fit = sm.OLS(data["TOTEMP"], sm.add_constant(data[columns])).fit()
    return [
        check("NIST Longley, wyraz wolny", fit.params["const"], -3482258.63459582),
        check("NIST Longley, R²", fit.rsquared, 0.995479004577296),
    ]


def balanced_anova():
    """ANOVA dwuczynnikowa na zmyślonych danych, porównana ze wzorami na sumy kwadratów."""
    rows = [
        (part, operator, 10 + part * 0.5 + operator * 0.1 + ((part * 7 + operator * 5 + trial * 3) % 11) * 0.02)
        for part in range(10)
        for operator in range(3)
        for trial in range(3)
    ]
    data = pd.DataFrame(rows, columns=["part", "operator", "y"])
    table = sm.stats.anova_lm(smf.ols("y ~ C(part) * C(operator)", data).fit(), typ=2)

    values = [row[2] for row in rows]
    grand = math.fsum(values) / len(values)

    def mean(selected):
        return math.fsum(selected) / len(selected)

    parts = [mean([y for p, _, y in rows if p == part]) for part in range(10)]
    cells = {(p, o): mean([y for a, b, y in rows if (a, b) == (p, o)]) for p in range(10) for o in range(3)}
    ms_part = 9 * math.fsum((m - grand) ** 2 for m in parts) / 9
    ms_error = math.fsum((y - cells[p, o]) ** 2 for p, o, y in rows) / 60
    return [check("ANOVA w układzie Gage R&R, F dla części", table.loc["C(part)", "F"], ms_part / ms_error)]


json.dumps(longley() + balanced_anova())
