// Row-major atlas indices are tied to immutable card IDs, never to localized names,
// the filtered codex, or the order of a shuffled deck. The final sheet has three spare cells.
// prettier-ignore
const sheets = [
  // day-cards.webp (the first twelve panels use a 3 x 4 grid)
  [
    'day_off', 'fit_1', 'day_push',
    'day_clear', 'day_task', 'day_in',
    'combo_jab', 'friday_req', 'commute_12',
    'commute_20', 'commute_28', 'office_127',
  ],
  // panels-01.webp
  [
    'ping', 'at_all', 'ppt_align', 'pip_plan',
    'audit_bomb', 'bug_prod', 'blame_bash', 'boss_stare',
    'all_meeting', 'cc_boss', 'layoff_n1', 'wifi_down',
    'monthly_ppt', 'team_build', 'elevator_jam', 'steal_ppt',
    'credit_steal', 'swap_seat', 'copy_self', 'hand_reroll',
  ],
  // panels-02.webp
  [
    'pass_bomb', 'salary_day', 'freeze_pc', 'read_no_reply',
    'ot_curse', 'deadline_rush', 'mute_mic', 'blame',
    'coffee', 'brainstorm', 'earphones', 'off_work_bell',
    'office_0', 'office_1', 'office_9', 'office_43',
    'office_49', 'luck_0', 'luck_5', 'luck_6',
  ],
  // panels-03.webp
  [
    'luck_10', 'office_113', 'office_114', 'office_115',
    'office_116', 'office_117', 'office_118', 'office_119',
    'office_120', 'office_121', 'office_122', 'office_123',
    'office_124', 'office_125', 'office_126', 'fit_7',
    'fit_12', 'fit_19', 'fit_20', 'fit_24',
  ],
  // panels-04.webp
  [
    'fit_31', 'fit_33', 'fit_40', 'fit_43',
    'fit_44', 'fit_50', 'fit_62', 'fit_63',
    'fit_68', 'fit_74', 'fit_77', 'fit_79',
    'fit_81', 'fit_86', 'fit_92', 'fit_95',
    'fit_98', 'fit_101', 'fit_102', 'fit_103',
  ],
  // panels-05.webp
  [
    'fit_104', 'fit_105', 'fit_106', 'fit_107',
    'fit_108', 'fit_109', 'fit_110', 'fit_111',
    'fit_112', 'fit_113', 'fit_114', 'fit_115',
    'fun_1', 'fun_5', 'fun_8', 'fun_9',
    'fun_11', 'fun_13', 'fun_19', 'fun_22',
  ],
  // panels-06.webp
  [
    'fun_24', 'fun_27', 'fun_34', 'fun_41',
    'fun_42', 'fun_44', 'fun_64', 'fun_68',
    'fun_70', 'fun_78', 'fun_87', 'fun_88',
    'fun_94', 'fun_95', 'fun_98', 'fun_101',
    'fun_102', 'fun_103', 'fun_104', 'fun_105',
  ],
  // panels-07.webp
  [
    'fun_106', 'fun_107', 'fun_108', 'fun_109',
    'fun_110', 'fun_111', 'fun_112', 'fun_113',
    'fun_114', 'fun_115', 'food_1', 'food_6',
    'food_11', 'food_17', 'food_30', 'food_32',
    'food_37', 'food_40', 'food_44', 'food_50',
  ],
  // panels-08.webp
  [
    'food_51', 'food_59', 'food_60', 'food_63',
    'food_74', 'food_75', 'food_81', 'food_82',
    'food_88', 'food_90', 'food_93', 'food_95',
    'food_96', 'food_101', 'food_102', 'food_103',
    'food_104', 'food_105', 'food_106', 'food_107',
  ],
  // panels-09.webp
  [
    'food_108', 'food_109', 'food_110', 'food_111',
    'food_112', 'food_113', 'food_114', 'food_115',
    'commute_1', 'commute_2', 'commute_3', 'commute_4',
    'commute_5', 'commute_6', 'commute_7', 'commute_8',
    'commute_9', 'commute_10', 'commute_11', 'commute_13',
  ],
  // panels-10.webp
  [
    'commute_14', 'commute_15', 'commute_16', 'commute_17',
    'commute_18', 'commute_19', 'commute_21', 'commute_22',
    'commute_23', 'commute_24', 'commute_25', 'commute_26',
    'commute_27', 'day_fire', 'day_cover', 'day_sync',
    'day_peer',
  ],
];

export const panels = new Map();
sheets.forEach((ids, sheet) => {
  const cols = sheet === 0 ? 3 : 4;
  const rows = sheet === 0 ? 4 : 5;
  ids.forEach((id, index) => {
    panels.set(id, {
      sheet,
      x: ((index % cols) * 100) / (cols - 1),
      y: (Math.floor(index / cols) * 100) / (rows - 1),
    });
  });
});
