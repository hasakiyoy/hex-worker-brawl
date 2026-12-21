// Keep stable IDs from the original definitions. Removing rows there would renumber
// cards referenced by saved reports, translations, opening plans and animations.
const core = {
  office: new Set([
    'ping', 'at_all', 'friday_req', 'ppt_align', 'pip_plan', 'audit_bomb', 'bug_prod',
    'blame_bash', 'combo_jab', 'boss_stare', 'all_meeting', 'cc_boss', 'layoff_n1',
    'wifi_down', 'monthly_ppt', 'team_build', 'elevator_jam',
    'steal_ppt', 'credit_steal', 'swap_seat', 'copy_self', 'hand_reroll', 'pass_bomb',
    'salary_day', 'freeze_pc', 'read_no_reply', 'ot_curse', 'deadline_rush', 'mute_mic',
    'blame', 'coffee', 'brainstorm', 'earphones', 'off_work_bell',
    'office_0', 'office_1', 'office_9', 'office_43', 'office_49',
    'luck_0', 'luck_5', 'luck_6', 'luck_10',
  ]),
  fit: numbered('fit', [
    1, 7, 12, 19, 20, 24, 31, 33, 40, 43, 44, 50, 62, 63, 68, 74, 77, 79, 81, 86,
    92, 95, 98,
  ]),
  fun: numbered('fun', [
    1, 5, 8, 9, 11, 13, 19, 22, 24, 27, 34, 41, 42, 44, 64, 68, 70, 78, 87, 88,
    94, 95, 98,
  ]),
  food: numbered('food', [
    1, 6, 11, 17, 30, 32, 37, 40, 44, 50, 51, 59, 60, 63, 74, 75, 81, 82, 88, 90,
    93, 95, 96,
  ]),
  commute: numbered('commute', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]),
};

function numbered(theme, numbers) {
  return new Set(numbers.map((n) => theme + '_' + n));
}

export function activeCards(theme, cards) {
  // Each theme keeps its complete 6–10 promotion ladder.
  return cards.filter((card) => core[theme].has(card.id) || card.cost >= 6);
}
