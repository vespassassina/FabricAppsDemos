"""
Executive briefing ledger generator.
Pure notebook cell: define generate() -> dict with string keys to list of dict rows.
No standalone entrypoint. Run via: python -c 'import runpy; runpy.run_path(...)'

Design notes (see docs/experiences/01-executive.md):
- 16 units (4 regions x 4 channels), 36 accounts (6 families x 6 real account
  labels), 24 months (2025-01 .. 2026-12, last month open).
- Budgets are frozen once per calendar year (one `budget_version` per year).
  Actuals carry a distinct version per closed month (a "model close version").
- Fees and rebates are derived directly from processed payment volume and a
  per-channel yield in basis points (tens of bps), never independent of
  payments, so fee revenue structurally never exceeds processed value.
  Retail and Corporate are the two dominant (higher-volume, higher-yield)
  channels; Online and Partner are smaller and lower-yield.
- Income, payroll, operating and cost families scale with unit size and
  region; cost families spike on quarter-end close months. All arithmetic is
  integer percent scaling (no floats) to keep cents exact.
- At the latest closed month, payment volume shifts disproportionately
  toward the lower-yield channels, pulling the blended net fee yield below
  plan even though every channel's own fee revenue still grows (net fees
  stay favourable). The "One-off Service Charge" account has a zero base
  everywhere; a single explicit EUR 320,000 actual booking against North
  Retail in November is what tips the overall contribution into a shortfall
  versus plan while the total actual contribution itself stays positive.
- All timestamps are deterministic UTC instants ("Z"), not a fixed local
  offset, so they stay correct across summer and winter months.
- Shared generation provenance lives once in an immutable `run` manifest
  (run_id, revision, generated_at placed after the last period close) rather
  than being repeated on every row; only the row-specific posting timestamp
  and source reference vary per balance.
"""


def generate():
    """
    Generate synthetic ledger for executive briefing.

    Returns:
        dict: Keys 'units', 'accounts', 'periods', 'balances',
        'payment_volume' and 'run' (shared provenance manifest).
    """
    import calendar
    import datetime as dt
    import hashlib

    def scale(value, pct):
        return value * pct // 100

    def working_days(year, month):
        count = 0
        for day in range(1, calendar.monthrange(year, month)[1] + 1):
            if dt.date(year, month, day).weekday() < 5:
                count += 1
        return count

    def add_business_days(date, n):
        d = date
        added = 0
        while added < n:
            d = d + dt.timedelta(days=1)
            if d.weekday() < 5:
                added += 1
        return d

    # ---- Dimensions -------------------------------------------------
    regions = ['North', 'South', 'East', 'West']
    channels = ['Retail', 'Corporate', 'Online', 'Partner']
    channel_business_line = {
        'Retail': 'Direct',
        'Online': 'Direct',
        'Corporate': 'Wholesale',
        'Partner': 'Wholesale',
    }
    size_tiers = ['Large', 'Medium', 'Small']
    size_pct_map = {'Large': 130, 'Medium': 100, 'Small': 70}

    units = []
    for r_idx, region in enumerate(regions):
        for c_idx, channel in enumerate(channels):
            unit_idx = r_idx * 4 + c_idx
            unit_id = f"U{unit_idx + 1:02d}"
            units.append({
                'unit_id': unit_id,
                'region': region,
                'channel': channel,
                'business_line': channel_business_line[channel],
                'size_tier': size_tiers[unit_idx % 3],
                'active_from': '2024-01-01',
                'active_to': None,
            })

    families = ['Income', 'Fees', 'Rebates', 'Payroll', 'Operating', 'Costs']
    family_sign = {
        'Income': 1, 'Fees': 1,
        'Rebates': -1, 'Payroll': -1, 'Operating': -1, 'Costs': -1,
    }
    family_labels = {
        'Income': [
            'Net Interest Income', 'Card Interchange Income',
            'Account Service Fees Income', 'FX Spread Income',
            'Merchant Acquiring Income', 'Trade Finance Income',
        ],
        'Fees': [
            'Card Transaction Fees', 'Wire Transfer Fees',
            'Account Maintenance Fees', 'FX Conversion Fees',
            'ATM Withdrawal Fees', 'Overdraft Fees',
        ],
        'Rebates': [
            'Loyalty Rebates', 'Merchant Volume Rebates',
            'Corporate Fee Rebates', 'Partner Referral Rebates',
            'Promotional Rebates', 'Service Credit Rebates',
        ],
        'Payroll': [
            'Front Office Salaries', 'Operations Salaries',
            'Risk and Compliance Salaries', 'Technology Salaries',
            'Management Salaries', 'Contractor Payroll',
        ],
        'Operating': [
            'Premises and Facilities', 'IT Infrastructure',
            'Professional Services', 'Marketing and Promotion',
            'Travel and Entertainment', 'Office Supplies',
        ],
        'Costs': [
            'Card Network Fees', 'Settlement Processing Costs',
            'Regulatory Compliance Costs', 'Fraud Losses',
            'Customer Remediation Costs', 'One-off Service Charge',
        ],
    }
    # Income, payroll, operating and (non-fee) costs are independent of
    # processed payment volume. Fees and rebates are derived below from
    # processed_cents and a per-channel yield, never set independently.
    family_base_cents = {
        'Income': [8_000_000, 6_500_000, 5_000_000, 4_000_000, 3_200_000, 2_500_000],
        'Payroll': [2_800_000, 2_200_000, 1_800_000, 1_500_000, 1_200_000, 900_000],
        'Operating': [1_100_000, 900_000, 750_000, 600_000, 500_000, 400_000],
        # The sixth account ("One-off Service Charge") has a zero base: it
        # only ever carries the single explicit November booking below.
        'Costs': [700_000, 600_000, 500_000, 450_000, 400_000, 0],
    }
    # Six distinct account shares per family, summing to 100, so sub-accounts
    # are realistically uneven rather than identical.
    fee_weights = [30, 22, 18, 14, 10, 6]
    rebate_weights = [28, 22, 18, 14, 11, 7]

    accounts = []
    bridge_order = 0
    for family in families:
        for acc_idx in range(6):
            account_id = f"ACC{len(accounts) + 1:02d}"
            accounts.append({
                'account_id': account_id,
                'family': family,
                'label': family_labels[family][acc_idx],
                'sign': family_sign[family],
                'bridge_order': bridge_order,
            })
            bridge_order += 1

    region_income_pct = {'North': 112, 'South': 100, 'East': 100, 'West': 92}
    region_cost_pct = {'North': 108, 'South': 100, 'East': 97, 'West': 102}
    # Processed volume: Retail and Corporate are the two dominant channels.
    region_volume_pct = {'North': 115, 'South': 100, 'East': 100, 'West': 90}
    channel_volume_pct = {'Retail': 140, 'Corporate': 125, 'Online': 70, 'Partner': 65}
    lower_yield_channels = {'Online', 'Partner'}
    # Net fee yield in basis points (tens of bps), channel-specific.
    channel_yield_bps = {'Retail': 34, 'Corporate': 30, 'Online': 19, 'Partner': 16}
    channel_rebate_bps = {'Retail': 6, 'Corporate': 5, 'Online': 4, 'Partner': 3}
    BASE_PROCESSED_CENTS = 40_000_000  # EUR 400,000 reference monthly volume
    quarter_end_months = {3, 6, 9, 12}
    BUDGETED_WORKING_DAYS = 21
    LATEST_CLOSED_MONTH = '2026-11'
    NORTH_ONE_OFF_CENTS = 32_000_000  # EUR 320,000 single North Retail booking

    # ---- Periods ------------------------------------------------------
    budget_version_by_year = {2025: 'FY2025-Budget-v1', 2026: 'FY2026-Budget-v1'}
    month_order = [(year, month) for year in (2025, 2026) for month in range(1, 13)]

    periods = []
    period_map = {}
    for idx, (year, month) in enumerate(month_order):
        month_str = f"{year}-{month:02d}"
        is_closed = idx != len(month_order) - 1  # last month (2026-12) still open
        if is_closed:
            next_year, next_month = (year, month + 1) if month < 12 else (year + 1, 1)
            close_day = add_business_days(dt.date(next_year, next_month, 1), 4)
            closed_at = f"{close_day.isoformat()}T18:00:00Z"
        else:
            closed_at = None
        period = {
            'month': month_str,
            'year': year,
            'closed': is_closed,
            'budget_version': budget_version_by_year[year],
            'closed_at': closed_at,
        }
        periods.append(period)
        period_map[month_str] = period

    last_closed_period = [p for p in periods if p['closed']][-1]
    last_close_dt = dt.datetime.fromisoformat(last_closed_period['closed_at'][:-1])

    # ---- Payment volume (computed first: fees and rebates derive from it) --
    payment_volumes = []
    processed_lookup = {}  # (month, unit_id, scenario) -> processed_cents
    for month_idx, (year, month) in enumerate(month_order):
        month_str = f"{year}-{month:02d}"
        period = period_map[month_str]
        actual_days_pct = working_days(year, month) * 100 // BUDGETED_WORKING_DAYS

        for unit_idx, unit in enumerate(units):
            unit_id = unit['unit_id']
            region = unit['region']
            channel = unit['channel']
            size_pct = size_pct_map[unit['size_tier']]

            plan_processed = scale(BASE_PROCESSED_CENTS, size_pct)
            plan_processed = scale(plan_processed, channel_volume_pct[channel])
            plan_processed = scale(plan_processed, region_volume_pct[region])

            payment_volumes.append({
                'month': month_str,
                'unit_id': unit_id,
                'scenario': 'Plan',
                'version': period['budget_version'],
                'processed_cents': plan_processed,
            })
            processed_lookup[(month_str, unit_id, 'Plan')] = plan_processed

            if not period['closed']:
                continue

            if month_str == LATEST_CLOSED_MONTH:
                growth_pct = 135 if channel in lower_yield_channels else 118
            else:
                growth_pct = 100 + ((month_idx + unit_idx) % 7 - 2)
            actual_processed = scale(plan_processed, growth_pct)
            actual_processed = scale(actual_processed, actual_days_pct)

            payment_volumes.append({
                'month': month_str,
                'unit_id': unit_id,
                'scenario': 'Actual',
                'version': f"Actual-Close-{month_str}",
                'processed_cents': actual_processed,
            })
            processed_lookup[(month_str, unit_id, 'Actual')] = actual_processed

    # ---- Balances -----------------------------------------------------
    balances = []
    for month_idx, (year, month) in enumerate(month_order):
        month_str = f"{year}-{month:02d}"
        period = period_map[month_str]
        quarter_end = month in quarter_end_months
        actual_version = f"Actual-Close-{month_str}"
        plan_posted_at = f"{year - 1}-12-05T09:00:00Z"

        if period['closed']:
            close_day = dt.date.fromisoformat(period['closed_at'][:10])
            close_dt = dt.datetime(close_day.year, close_day.month, close_day.day, 18, 0, 0)
        else:
            close_dt = None

        actual_days_pct = working_days(year, month) * 100 // BUDGETED_WORKING_DAYS
        # At the latest closed month, rebates grow a little faster than fee
        # revenue (more volume-linked payouts), nudging blended net yield
        # down alongside the channel mix shift, while fees themselves still
        # grow (net fees stay favourable).
        latest_rebate_pct = 115

        for unit_idx, unit in enumerate(units):
            region = unit['region']
            channel = unit['channel']
            unit_id = unit['unit_id']
            size_pct = size_pct_map[unit['size_tier']]

            plan_processed = processed_lookup[(month_str, unit_id, 'Plan')]
            actual_processed = processed_lookup.get((month_str, unit_id, 'Actual'))

            for acc_idx, account in enumerate(accounts):
                account_id = account['account_id']
                family = account['family']
                sign = account['sign']

                if family in ('Fees', 'Rebates'):
                    weights = fee_weights if family == 'Fees' else rebate_weights
                    weight = weights[acc_idx % 6]
                    bps = channel_yield_bps[channel] if family == 'Fees' else channel_rebate_bps[channel]
                    plan_total = plan_processed * bps // 10000
                    plan_magnitude = plan_total * weight // 100
                else:
                    base = family_base_cents[family][acc_idx % 6]
                    plan_magnitude = scale(base, size_pct)
                    if family == 'Income':
                        plan_magnitude = scale(plan_magnitude, region_income_pct[region])
                    else:
                        plan_magnitude = scale(plan_magnitude, region_cost_pct[region])
                    if family in ('Operating', 'Costs') and quarter_end:
                        plan_magnitude = scale(plan_magnitude, 115)

                balances.append({
                    'month': month_str,
                    'unit_id': unit_id,
                    'account_id': account_id,
                    'scenario': 'Plan',
                    'version': period['budget_version'],
                    'amount_cents': sign * plan_magnitude,
                    'source_ref': f"plan-{month_str}-{unit_id}-{account_id}",
                    'posted_at': plan_posted_at,
                })

                if not period['closed']:
                    continue

                if family in ('Fees', 'Rebates'):
                    bps = channel_yield_bps[channel] if family == 'Fees' else channel_rebate_bps[channel]
                    if family == 'Rebates' and month_str == LATEST_CLOSED_MONTH:
                        bps = scale(bps, latest_rebate_pct)
                    actual_total = actual_processed * bps // 10000
                    actual_magnitude = actual_total * weight // 100
                else:
                    actual_magnitude = plan_magnitude
                    if family == 'Income':
                        actual_magnitude = scale(actual_magnitude, actual_days_pct)
                    variance_pct = 100 + ((month_idx + unit_idx + acc_idx) % 15 - 7)
                    actual_magnitude = scale(actual_magnitude, variance_pct)

                    if month_str == LATEST_CLOSED_MONTH:
                        if family == 'Income':
                            actual_magnitude = scale(actual_magnitude, 102)
                        elif family == 'Costs':
                            actual_magnitude = scale(actual_magnitude, 103)
                            if region == 'North' and channel == 'Retail' and acc_idx % 6 == 5:
                                actual_magnitude += NORTH_ONE_OFF_CENTS

                posted_offset_minutes = (unit_idx * 7 + acc_idx) % 180
                posted_dt = close_dt - dt.timedelta(minutes=posted_offset_minutes)

                balances.append({
                    'month': month_str,
                    'unit_id': unit_id,
                    'account_id': account_id,
                    'scenario': 'Actual',
                    'version': actual_version,
                    'amount_cents': sign * actual_magnitude,
                    'source_ref': f"actual-{month_str}-{unit_id}-{account_id}",
                    'posted_at': posted_dt.isoformat() + 'Z',
                })

    run_manifest_generated_at = (last_close_dt + dt.timedelta(days=1)).isoformat() + 'Z'
    revision = 1
    run_id = hashlib.sha256(
        f"executive-ledger|seed=deterministic-index-formula-v1|revision={revision}".encode()
    ).hexdigest()[:16]

    run = {
        'generator': 'executive.py',
        'run_id': run_id,
        'revision': revision,
        'generated_at': run_manifest_generated_at,
        'seed': 'deterministic-index-formula-v1',
        'months': len(month_order),
        'units': len(units),
        'accounts': len(accounts),
    }

    return {
        'units': units,
        'accounts': accounts,
        'periods': periods,
        'balances': balances,
        'payment_volume': payment_volumes,
        'run': run,
    }
