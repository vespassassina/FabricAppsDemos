"""
D47 Building proofs for fabric/streaming/signals_model.py: the North Block replay day and the
six-room live waves. Standard library only. No Fabric, no network, no writes.

Run: python -B -m unittest discover -s tests -p "building_*.py"
The interface stub building_day() returns no frames, so the day tests fail on their expectations
(96 frames, times and occupancy). Live-wave tests are behavioural: build() still emits kwh, not power_kw.
"""
import importlib.util
import math
import os
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOMS = ['R101', 'R102', 'R103', 'R201', 'R202', 'R203']
ROOM_KEYS = {'id', 'power_kw', 'heating', 'occupied', 'wifi', 'motion', 'lights'}
LIVE_METRICS = {'power_kw', 'heating', 'occupied', 'wifi', 'motion', 'lights'}
RUN = 'S20261219T1100Z'


def load_model():
    path = os.path.join(ROOT, 'fabric', 'streaming', 'signals_model.py')
    spec = importlib.util.spec_from_file_location('signals_model_d47', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


model = load_model()


def is_int(value):
    # bool is an int subclass, so compare the exact type.
    return type(value) is int


def occupied_count(frame):
    return sum(1 for room in frame['rooms'] if room['occupied'] == 1)


def total_power(frame):
    return sum(room['power_kw'] for room in frame['rooms'])


def power_values(rows, entity='R101'):
    return [r['Value'] for r in rows if r['EntityId'] == entity and r['Metric'] == 'power_kw']


class BuildingDayShape(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.day = model.building_day()

    def test_envelope_names_the_fixed_wednesday_and_quarter_hours(self):
        self.assertEqual(set(self.day), {'domain', 'day', 'offset', 'intervalMinutes', 'frames'})
        self.assertEqual(self.day['domain'], 'building')
        self.assertEqual(self.day['day'], '2026-12-16')
        self.assertEqual(self.day['offset'], '+01:00')
        self.assertTrue(is_int(self.day['intervalMinutes']))
        self.assertEqual(self.day['intervalMinutes'], 15)

    def test_ninety_six_frames_in_slot_order(self):
        self.assertEqual(len(self.day['frames']), 96)
        self.assertEqual([f['slot'] for f in self.day['frames']], list(range(96)))
        self.assertTrue(all(is_int(f['slot']) for f in self.day['frames']))

    def test_every_frame_lists_all_six_rooms_in_order(self):
        for frame in self.day['frames']:
            self.assertEqual(set(frame), {'slot', 'rooms'}, frame['slot'])
            self.assertEqual([r['id'] for r in frame['rooms']], ROOMS, frame['slot'])

    def test_room_readings_have_the_contract_keys_and_types(self):
        for frame in self.day['frames']:
            for room in frame['rooms']:
                where = (frame['slot'], room['id'])
                self.assertEqual(set(room), ROOM_KEYS, where)
                power = room['power_kw']
                self.assertIn(type(power), (int, float), where)
                self.assertTrue(math.isfinite(power), where)
                self.assertGreaterEqual(power, 0, where)
                for key in ('heating', 'motion', 'lights'):
                    self.assertTrue(is_int(room[key]) and room[key] in (0, 1), (where, key))
                self.assertTrue(room['occupied'] is None or (is_int(room['occupied']) and room['occupied'] in (0, 1)), where)
                self.assertTrue(is_int(room['wifi']) and room['wifi'] >= 0, where)

    def test_the_same_day_is_returned_every_time(self):
        self.assertEqual(model.building_day(), self.day)


class BuildingDayBehaviour(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.frames = model.building_day()['frames']

    def test_0830_has_more_occupied_rooms_and_power_than_midnight(self):
        # Slot 34 is 08:30 and slot 0 is 00:00 at 15-minute intervals.
        self.assertGreater(occupied_count(self.frames[34]), occupied_count(self.frames[0]))
        self.assertGreater(total_power(self.frames[34]), total_power(self.frames[0]))

    def test_preheat_warms_an_empty_room_before_arrivals(self):
        # Slots 24 to 31 are 06:00 to 07:45, before the 08:00 arrival in slot 32.
        hits = [(f['slot'], r['id']) for f in self.frames[24:32] for r in f['rooms']
                if r['heating'] == 1 and r['occupied'] == 0]
        self.assertTrue(hits, 'no empty room is heated between 06:00 and 07:45')

    def test_lunch_dip_is_below_late_morning_and_early_afternoon(self):
        # Slot 50 is 12:30, slot 46 is 11:30 and slot 54 is 13:30.
        self.assertLess(total_power(self.frames[50]), total_power(self.frames[46]))
        self.assertLess(total_power(self.frames[50]), total_power(self.frames[54]))

    def test_lights_left_on_after_hours_in_an_empty_room(self):
        # Slots 88 to 95 are 22:00 to 23:45.
        hits = [(f['slot'], r['id']) for f in self.frames[88:96] for r in f['rooms']
                if r['lights'] == 1 and r['occupied'] == 0]
        self.assertTrue(hits, 'no empty room has lights on after 22:00')

    def test_unknown_occupancy_is_null_and_never_zero(self):
        unknown = [(f['slot'], r['id']) for f in self.frames for r in f['rooms'] if r['occupied'] is None]
        self.assertTrue(unknown, 'the day shows no unknown occupancy')


class LiveBuildingWaves(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows, cls.facts = model.build(RUN, 6, 60, 'building')
        cls.waves = model.waves_of(cls.rows, cls.facts)

    def test_each_room_emits_the_six_building_metrics(self):
        for room in ROOMS:
            metrics = {r['Metric'] for r in self.rows if r['EntityId'] == room}
            self.assertEqual(metrics, LIVE_METRICS, room)

    def test_kwh_is_replaced_by_power_kw_for_building(self):
        self.assertNotIn('kwh', {r['Metric'] for r in self.rows})

    def test_power_kw_is_labelled_in_kilowatts(self):
        units = {r['Unit'] for r in self.rows if r['Metric'] == 'power_kw'}
        self.assertEqual(units, {'kW'})

    def test_r202_is_silent_from_the_silent_wave_onwards(self):
        silent = self.facts['silentFromWave']
        self.assertEqual(silent, 3)
        before = [r for w in self.waves[:silent] for r in w if r['EntityId'] == 'R202']
        after = [r for w in self.waves[silent:] for r in w if r['EntityId'] == 'R202']
        self.assertTrue(before, 'R202 must report before it goes silent')
        self.assertEqual(after, [], 'silence is the signal: no rows at all after the silent wave')

    def test_r203_power_is_stale_and_unknown_in_every_wave(self):
        power = [r for r in self.rows if r['EntityId'] == 'R203' and r['Metric'] == 'power_kw']
        self.assertEqual(len(power), 6)
        self.assertTrue(all(r['Value'] is None and r['Quality'] == 'stale' for r in power))

    def test_r203_other_readings_stay_ok(self):
        other = [r for r in self.rows if r['EntityId'] == 'R203' and r['Metric'] != 'power_kw']
        self.assertTrue(other)
        self.assertTrue(all(r['Quality'] == 'ok' for r in other))

    def test_late_and_duplicate_events_are_still_present(self):
        self.assertEqual(self.facts['late'], 1)
        self.assertEqual(self.facts['duplicates'], 1)

    def test_the_same_run_id_reproduces_every_row(self):
        again, _ = model.build(RUN, 6, 60, 'building')
        self.assertEqual(again, self.rows)

    def test_another_run_id_gives_a_different_power_series(self):
        other, _ = model.build('S20261219T1101Z', 6, 60, 'building')
        self.assertTrue(power_values(self.rows), 'R101 must have power_kw values to compare')
        self.assertNotEqual(power_values(other), power_values(self.rows))


class LiveBuildingCaps(unittest.TestCase):
    def assertAccepted(self, waves, interval):
        _, facts = model.build(RUN, waves, interval, 'building')
        self.assertEqual((facts['waves'], facts['intervalSec']), (waves, interval))

    def assertRefused(self, waves, interval):
        with self.assertRaises(ValueError):
            model.build(RUN, waves, interval, 'building')

    def test_minimum_six_waves_is_accepted(self):
        self.assertAccepted(6, 60)

    def test_five_waves_is_refused(self):
        self.assertRefused(5, 60)

    def test_maximum_twenty_waves_is_accepted(self):
        self.assertAccepted(20, 45)

    def test_twenty_one_waves_is_refused(self):
        self.assertRefused(21, 40)

    def test_minimum_five_second_interval_is_accepted(self):
        self.assertAccepted(6, 5)

    def test_four_second_interval_is_refused(self):
        self.assertRefused(6, 4)

    def test_maximum_120_second_interval_is_accepted(self):
        self.assertAccepted(6, 120)

    def test_121_second_interval_is_refused(self):
        self.assertRefused(6, 121)

    def test_run_length_of_exactly_900_seconds_is_accepted(self):
        self.assertAccepted(15, 60)

    def test_run_length_of_901_seconds_is_refused(self):
        self.assertRefused(17, 53)

    def test_malformed_run_id_is_refused(self):
        with self.assertRaises(ValueError):
            model.build('S20261219T1100', 6, 60, 'building')

    def test_unknown_domain_is_refused(self):
        with self.assertRaises(ValueError):
            model.build(RUN, 6, 60, 'hospital')


if __name__ == '__main__':
    unittest.main()
