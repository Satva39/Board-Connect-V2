export const shorthands = undefined;

export async function up(pgm) {
  pgm.createTable('users', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    username: { type: 'varchar(24)', notNull: true, unique: true },
    email: { type: 'varchar(254)', notNull: true, unique: true },
    password_hash: { type: 'text', notNull: true },
    avatar_url: { type: 'text' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.createTable('rooms', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    code: { type: 'varchar(6)', notNull: true, unique: true },
    name: { type: 'varchar(48)', notNull: true },
    game_id: { type: 'varchar(32)', notNull: true },
    host_user_id: { type: 'uuid', references: 'users(id)', onDelete: 'SET NULL' },
    mode: { type: 'varchar(24)', notNull: true },
    max_players: { type: 'smallint', notNull: true },
    bot_count: { type: 'smallint', notNull: true, default: 0 },
    bot_difficulty: { type: 'varchar(16)', notNull: true, default: 'medium' },
    is_private: { type: 'boolean', notNull: true, default: true },
    status: { type: 'varchar(20)', notNull: true, default: 'waiting' },
    settings: { type: 'jsonb', notNull: true, default: pgm.func("'{}'::jsonb") },
    state_version: { type: 'bigint', notNull: true, default: 0 },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    deleted_at: { type: 'timestamptz' },
    code_reusable_at: { type: 'timestamptz' },
  });
  pgm.addConstraint('rooms', 'rooms_status_check', { check: "status IN ('waiting','in_progress','completed','deleted')" });
  pgm.createIndex('rooms', ['game_id', 'status', 'is_private']);
  pgm.createTable('room_members', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    room_id: { type: 'uuid', notNull: true, references: 'rooms(id)', onDelete: 'CASCADE' },
    user_id: { type: 'uuid', references: 'users(id)', onDelete: 'CASCADE' },
    bot_key: { type: 'varchar(64)' },
    display_name: { type: 'varchar(32)', notNull: true },
    seat_number: { type: 'smallint', notNull: true },
    is_bot: { type: 'boolean', notNull: true, default: false },
    bot_difficulty: { type: 'varchar(16)' },
    status: { type: 'varchar(16)', notNull: true, default: 'active' },
    joined_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    left_at: { type: 'timestamptz' },
  });
  pgm.addConstraint('room_members', 'room_members_actor_check', { check: '(is_bot = true AND bot_key IS NOT NULL AND user_id IS NULL) OR (is_bot = false AND user_id IS NOT NULL AND bot_key IS NULL)' });
  pgm.addConstraint('room_members', 'room_members_status_check', { check: "status IN ('active','left','hidden','removed')" });
  pgm.createIndex('room_members', ['room_id', 'seat_number'], { unique: true, where: "status IN ('active','hidden')" });
  pgm.createIndex('room_members', ['room_id', 'user_id'], { unique: true, where: 'user_id IS NOT NULL' });
  pgm.createIndex('room_members', ['user_id', 'status']);
  pgm.createTable('game_sessions', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    room_id: { type: 'uuid', notNull: true, unique: true, references: 'rooms(id)', onDelete: 'CASCADE' },
    game_id: { type: 'varchar(32)', notNull: true },
    state: { type: 'jsonb', notNull: true, default: pgm.func("'{}'::jsonb") },
    public_state: { type: 'jsonb', notNull: true, default: pgm.func("'{}'::jsonb") },
    state_version: { type: 'bigint', notNull: true, default: 0 },
    current_turn_user_id: { type: 'uuid', references: 'users(id)', onDelete: 'SET NULL' },
    current_turn_member_id: { type: 'uuid', references: 'room_members(id)', onDelete: 'SET NULL' },
    started_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    completed_at: { type: 'timestamptz' },
  });
  pgm.createTable('game_actions', {
    id: { type: 'bigserial', primaryKey: true },
    room_id: { type: 'uuid', notNull: true, references: 'rooms(id)', onDelete: 'CASCADE' },
    user_id: { type: 'uuid', references: 'users(id)', onDelete: 'SET NULL' },
    client_action_id: { type: 'uuid', notNull: true },
    action_type: { type: 'varchar(64)', notNull: true },
    action: { type: 'jsonb', notNull: true },
    resulting_version: { type: 'bigint', notNull: true },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('game_actions', 'game_actions_client_action_unique', { unique: ['room_id', 'client_action_id'] });
  pgm.createIndex('game_actions', ['room_id', 'id']);
  pgm.createTable('user_sessions', {
    sid: { type: 'varchar(255)', primaryKey: true },
    sess: { type: 'json', notNull: true },
    expire: { type: 'timestamp(6)', notNull: true },
  });
  pgm.createIndex('user_sessions', 'expire');
  pgm.createTable('player_stats', {
    user_id: { type: 'uuid', primaryKey: true, references: 'users(id)', onDelete: 'CASCADE' },
    matches_played: { type: 'integer', notNull: true, default: 0 },
    matches_won: { type: 'integer', notNull: true, default: 0 },
    minutes_played: { type: 'integer', notNull: true, default: 0 },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.createTable('socket_io_attachments', {
    id: { type: 'bigserial', unique: true },
    created_at: { type: 'timestamptz', default: pgm.func('now()') },
    payload: { type: 'bytea' },
  });
}

export async function down(pgm) {
  pgm.dropTable('socket_io_attachments');
  pgm.dropTable('player_stats');
  pgm.dropTable('user_sessions');
  pgm.dropTable('game_actions');
  pgm.dropTable('game_sessions');
  pgm.dropTable('room_members');
  pgm.dropTable('rooms');
  pgm.dropTable('users');
}
