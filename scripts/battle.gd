class_name Battle
extends Node2D
## Layar pertempuran utama.
##
## Isi layar (landscape):
## - Kiri: benteng "Jantung Lumen" dengan dinding. HP habis = kalah.
## - Depan benteng: grid hero 3 kolom x 5 baris.
## - Kanan: monster muncul dan berjalan ke kiri, gelombang demi gelombang.
## - Bawah: HP benteng, energi Semangat, dan kartu hero.
##
## Cara main: ketuk kartu hero (butuh Semangat), lalu ketuk petak kosong di grid.
## Hero menyerang sendiri. Saat meteran hero penuh, ketuk kartunya untuk ultimate.

# --- Ukuran dan posisi (dalam piksel) ---
const LANES := 5
const GRID_COLS := 3
const FIELD_TOP := 70.0
const LANE_H := 100.0
const WALL_X := 150.0
const GRID_LEFT := 165.0
const CELL_W := 95.0

# --- Aturan dasar ---
const ENERGY_MAX := 10.0
const ENERGY_PER_SEC := 0.5
const FIRST_WAVE_DELAY := 6.0
const WAVE_BREAK := 4.0
const HERO_ORDER := ["kael", "bram", "pipa"]

var hero_defs: Dictionary
var monster_defs: Dictionary
var stage: Dictionary

var tower_max_hp := 300.0
var tower_hp := 300.0
var energy := 0.0
var is_over := false

var monsters: Array[Monster] = []
var placed: Dictionary = {}  # id hero -> Hero
var grid: Dictionary = {}  # Vector2i(kolom, baris) -> Hero
var selected_hero := ""

var _wave_index := -1
var _wave_active := false
var _spawn_queue: Array = []
var _spawn_timer := 0.0
var _break_timer := FIRST_WAVE_DELAY
var _tower_flash := 0.0
var _shake := 0.0
var _banner_tween: Tween

var _world: Node2D
var _ui: Dictionary = {}
var _cards: Dictionary = {}  # id hero -> Button


func _ready() -> void:
	hero_defs = Game.load_data("res://data/heroes.json")
	monster_defs = Game.load_data("res://data/monsters.json")
	stage = Game.load_data("res://data/stages/stage_%d.json" % Game.current_stage)
	tower_max_hp = stage.tower_hp
	tower_hp = tower_max_hp
	energy = stage.start_energy

	_world = Node2D.new()
	add_child(_world)
	_build_ui()
	_refresh_ui()
	show_banner(stage.name, Color(1, 0.95, 0.8))


func _process(delta: float) -> void:
	_tower_flash = maxf(0.0, _tower_flash - delta)
	_shake = maxf(0.0, _shake - delta * 30.0)
	position = Vector2(randf_range(-_shake, _shake), randf_range(-_shake, _shake))
	queue_redraw()
	if is_over:
		return

	energy = minf(ENERGY_MAX, energy + ENERGY_PER_SEC * delta)

	if _wave_active:
		_spawn_timer -= delta
		while not _spawn_queue.is_empty() and _spawn_timer <= 0.0:
			var entry: Dictionary = _spawn_queue.pop_front()
			_spawn_monster(entry.monster, entry.lane)
			_spawn_timer += entry.delay
		if _spawn_queue.is_empty() and monsters.is_empty():
			_wave_active = false
			if _wave_index >= stage.waves.size() - 1:
				_finish(true)
				return
			_break_timer = WAVE_BREAK
	else:
		_break_timer -= delta
		if _break_timer <= 0.0:
			_start_next_wave()
	_refresh_ui()


# ---------------------------------------------------------------------------
# Gelombang dan monster
# ---------------------------------------------------------------------------

func _start_next_wave() -> void:
	_wave_index += 1
	_wave_active = true
	_spawn_timer = 0.0
	_spawn_queue.clear()
	var wave: Dictionary = stage.waves[_wave_index]
	for group in wave.spawns:
		for i in int(group.count):
			# lane 0 di file data = baris acak, 1 sampai 5 = baris tertentu.
			var lane := randi_range(0, LANES - 1) if int(group.lane) == 0 else int(group.lane) - 1
			_spawn_queue.append({"monster": group.monster, "lane": lane, "delay": float(group.interval)})
	show_banner("Gelombang %d" % (_wave_index + 1), Color(1, 0.6, 0.5))


func _spawn_monster(monster_id: String, lane: int) -> void:
	var m := Monster.new()
	m.setup(monster_defs[monster_id], lane, self)
	m.position = Vector2(get_viewport_rect().size.x + 30.0, lane_y(lane))
	m.died.connect(_on_monster_died)
	_world.add_child(m)
	monsters.append(m)


func _on_monster_died(m: Monster) -> void:
	monsters.erase(m)


## Mencari musuh untuk hero: yang paling dekat ke dinding dan masih dalam jangkauan.
func find_target(hero: Hero) -> Monster:
	var best: Monster = null
	for m in monsters:
		if hero.data.same_lane_only:
			if m.lane != hero.lane or absf(m.position.x - hero.position.x) > hero.data.range:
				continue
		elif m.position.distance_to(hero.position) > hero.data.range:
			continue
		if best == null or m.position.x < best.position.x:
			best = m
	return best


func damage_area(center: Vector2, radius: float, amount: float) -> void:
	for m in monsters.duplicate():
		if m.position.distance_to(center) <= radius:
			m.take_damage(amount)


func damage_tower(amount: float) -> void:
	if is_over:
		return
	tower_hp = maxf(0.0, tower_hp - amount)
	_tower_flash = 0.15
	spawn_text(Vector2(WALL_X - 60, FIELD_TOP + 40), "-%d" % roundi(amount), Color(1, 0.4, 0.4))
	if tower_hp <= 0.0:
		_finish(false)


# ---------------------------------------------------------------------------
# Hero dan grid
# ---------------------------------------------------------------------------

func lane_y(lane: int) -> float:
	return FIELD_TOP + LANE_H * (lane + 0.5)


func cell_center(cell: Vector2i) -> Vector2:
	return Vector2(GRID_LEFT + CELL_W * (cell.x + 0.5), lane_y(cell.y))


func cell_at(pos: Vector2) -> Vector2i:
	var c := int(floor((pos.x - GRID_LEFT) / CELL_W))
	var r := int(floor((pos.y - FIELD_TOP) / LANE_H))
	if c < 0 or c >= GRID_COLS or r < 0 or r >= LANES:
		return Vector2i(-1, -1)
	return Vector2i(c, r)


func field_center() -> Vector2:
	return Vector2((GRID_LEFT + CELL_W * GRID_COLS + get_viewport_rect().size.x) / 2.0, lane_y(2))


func _unhandled_input(event: InputEvent) -> void:
	if is_over or selected_hero == "":
		return
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		var cell := cell_at(event.position)
		if cell.x < 0:
			selected_hero = ""
		elif grid.has(cell):
			show_banner("Petak sudah terisi", Color(1, 0.7, 0.4))
		else:
			_place_hero(selected_hero, cell)
		_refresh_ui()


func _place_hero(hero_id: String, cell: Vector2i) -> void:
	var data: Dictionary = hero_defs[hero_id]
	if energy < data.cost:
		show_banner("Semangat kurang", Color(1, 0.7, 0.4))
		return
	energy -= data.cost
	var h := Hero.new()
	h.setup(hero_id, data, cell.y, cell.x, self)
	h.position = cell_center(cell)
	h.charge_changed.connect(func(_h: Hero) -> void: _refresh_ui())
	_world.add_child(h)
	placed[hero_id] = h
	grid[cell] = h
	selected_hero = ""


func _on_card_pressed(hero_id: String) -> void:
	if is_over:
		return
	if placed.has(hero_id):
		var h: Hero = placed[hero_id]
		h.use_ultimate()
	elif selected_hero == hero_id:
		selected_hero = ""
	else:
		selected_hero = hero_id
	_refresh_ui()


# ---------------------------------------------------------------------------
# Efek
# ---------------------------------------------------------------------------

func spawn_projectile(from: Vector2, target: Monster, dmg: float, splash: float, speed: float, color: Color, arc: bool) -> void:
	var p := Projectile.new()
	p.setup(from, target, dmg, splash, speed, color, arc, self)
	_world.add_child(p)


func spawn_effect(kind: String, pos: Vector2, color: Color, radius: float) -> void:
	var e := Effect.new()
	e.kind = kind
	e.color = color
	e.radius = radius
	e.position = pos
	e.duration = 0.5 if kind == "beam" else 0.35
	_world.add_child(e)


func spawn_text(pos: Vector2, text: String, color: Color) -> void:
	var e := Effect.new()
	e.kind = "text"
	e.text = text
	e.color = color
	e.position = pos
	e.duration = 0.7
	_world.add_child(e)


func shake(amount: float) -> void:
	_shake = maxf(_shake, amount)


func show_banner(text: String, color: Color) -> void:
	var label: Label = _ui.banner
	label.text = text
	label.modulate = color
	if _banner_tween:
		_banner_tween.kill()
	var tween := create_tween()
	_banner_tween = tween
	tween.tween_property(label, "modulate:a", 1.0, 0.0)
	tween.tween_interval(1.2)
	tween.tween_property(label, "modulate:a", 0.0, 0.5)


# ---------------------------------------------------------------------------
# Menang / kalah
# ---------------------------------------------------------------------------

func _finish(won: bool) -> void:
	is_over = true
	selected_hero = ""
	Engine.time_scale = 1.0
	var panel: PanelContainer = _ui.result
	var title: Label = _ui.result_title
	var info: Label = _ui.result_info
	var next_btn: Button = _ui.result_next
	panel.visible = true
	if won:
		var pct := tower_hp / tower_max_hp
		var stars := 3 if pct > 0.7 else (2 if pct > 0.3 else 1)
		title.text = "Menang!"
		info.text = "%d dari 3 bintang\nJantung Lumen bertahan dengan HP %d%%." % [stars, roundi(pct * 100.0)]
		next_btn.visible = true
		if Game.current_stage >= Game.STAGE_COUNT:
			info.text += "\nSemua stage prototipe selesai!"
			next_btn.text = "Main dari awal"
	else:
		title.text = "Benteng jatuh..."
		info.text = "Bertahan sampai gelombang %d dari %d." % [_wave_index + 1, stage.waves.size()]
		next_btn.visible = false
	_refresh_ui()


func _on_retry() -> void:
	get_tree().reload_current_scene()


func _on_next() -> void:
	Game.current_stage = Game.current_stage + 1 if Game.current_stage < Game.STAGE_COUNT else 1
	get_tree().reload_current_scene()


func _on_speed() -> void:
	Engine.time_scale = 2.0 if Engine.time_scale < 1.5 else 1.0
	_refresh_ui()


# ---------------------------------------------------------------------------
# Gambar medan perang (kotak-kotak berwarna sebagai pengganti gambar asli)
# ---------------------------------------------------------------------------

func _draw() -> void:
	var w := get_viewport_rect().size.x
	# Tanah dan baris.
	for i in LANES:
		var c := Color(0.27, 0.36, 0.25) if i % 2 == 0 else Color(0.24, 0.32, 0.22)
		draw_rect(Rect2(0, FIELD_TOP + LANE_H * i, w, LANE_H), c)
	# Grid hero.
	for r in LANES:
		for c in GRID_COLS:
			var cell := Vector2i(c, r)
			var rect := Rect2(GRID_LEFT + CELL_W * c + 4, FIELD_TOP + LANE_H * r + 4, CELL_W - 8, LANE_H - 8)
			var free := not grid.has(cell)
			if selected_hero != "" and free:
				draw_rect(rect, Color(1, 1, 0.6, 0.18))
				draw_rect(rect, Color(1, 1, 0.6, 0.8), false, 2.0)
			else:
				draw_rect(rect, Color(1, 1, 1, 0.12), false, 2.0)
	# Benteng: dinding batu + menara kristal.
	var wall_color := Color(1, 0.5, 0.5) if _tower_flash > 0.0 else Color(0.55, 0.5, 0.42)
	draw_rect(Rect2(0, FIELD_TOP - 20, WALL_X, LANE_H * LANES + 20), wall_color)
	for i in 8:
		draw_rect(Rect2(WALL_X - 18, FIELD_TOP - 20 + i * 64, 18, 40), wall_color.darkened(0.25))
	var crystal_c := Vector2(WALL_X * 0.45, lane_y(2))
	var glow := clampf(tower_hp / tower_max_hp, 0.0, 1.0)
	var crystal := PackedVector2Array([
		crystal_c + Vector2(0, -90), crystal_c + Vector2(40, 0),
		crystal_c + Vector2(0, 90), crystal_c + Vector2(-40, 0)])
	draw_colored_polygon(crystal, Color(0.45, 0.85, 1.0).lerp(Color(0.35, 0.3, 0.4), 1.0 - glow))
	# Retakan muncul saat HP turun.
	var crack := Color(0.15, 0.12, 0.1)
	if glow < 0.6:
		draw_polyline(PackedVector2Array([Vector2(20, 120), Vector2(50, 170), Vector2(35, 220), Vector2(70, 270)]), crack, 3.0)
	if glow < 0.3:
		draw_polyline(PackedVector2Array([Vector2(110, 380), Vector2(80, 430), Vector2(115, 480), Vector2(90, 540)]), crack, 3.0)
		draw_polyline(crystal, crack, 2.0)


# ---------------------------------------------------------------------------
# Antarmuka (UI): dibuat lewat kode supaya semuanya ada di satu tempat
# ---------------------------------------------------------------------------

func _build_ui() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	layer.add_child(root)

	# Baris atas: nama stage, gelombang, tombol kecepatan.
	var top := HBoxContainer.new()
	top.set_anchors_preset(Control.PRESET_TOP_WIDE)
	top.offset_left = 16
	top.offset_right = -16
	top.offset_top = 10
	top.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(top)
	_ui.stage = _label(stage.name, 22)
	_ui.stage.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(_ui.stage)
	_ui.wave = _label("", 22)
	_ui.wave.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_ui.wave.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	top.add_child(_ui.wave)
	_ui.speed = Button.new()
	_ui.speed.custom_minimum_size = Vector2(90, 40)
	_ui.speed.pressed.connect(_on_speed)
	top.add_child(_ui.speed)

	# Tulisan besar di tengah ("Gelombang 2", nama ultimate, dll).
	_ui.banner = _label("", 44)
	_ui.banner.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_ui.banner.offset_top = 240
	_ui.banner.offset_left = -400
	_ui.banner.offset_right = 400
	_ui.banner.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_ui.banner.add_theme_color_override("font_outline_color", Color.BLACK)
	_ui.banner.add_theme_constant_override("outline_size", 8)
	_ui.banner.modulate.a = 0.0
	root.add_child(_ui.banner)

	# Panel bawah.
	var bottom := PanelContainer.new()
	bottom.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	bottom.offset_top = -134
	bottom.add_theme_stylebox_override("panel", _box(Color(0.1, 0.1, 0.14, 0.95), 0))
	root.add_child(bottom)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 16)
	bottom.add_child(row)

	var bars := VBoxContainer.new()
	bars.custom_minimum_size = Vector2(300, 0)
	bars.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_child(bars)
	_ui.hp_label = _label("", 18)
	bars.add_child(_ui.hp_label)
	_ui.hp_bar = _bar(Color(0.85, 0.25, 0.25))
	bars.add_child(_ui.hp_bar)
	_ui.energy_label = _label("", 18)
	bars.add_child(_ui.energy_label)
	_ui.energy_bar = _bar(Color(0.95, 0.75, 0.2))
	bars.add_child(_ui.energy_bar)

	_ui.hint = _label("", 16)
	_ui.hint.custom_minimum_size = Vector2(220, 0)
	_ui.hint.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_ui.hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_ui.hint.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	row.add_child(_ui.hint)

	for hero_id in HERO_ORDER:
		var card := Button.new()
		card.custom_minimum_size = Vector2(170, 110)
		card.add_theme_font_size_override("font_size", 17)
		card.pressed.connect(_on_card_pressed.bind(hero_id))
		row.add_child(card)
		_cards[hero_id] = card

	# Panel hasil (menang/kalah), tersembunyi sampai pertempuran selesai.
	var result := PanelContainer.new()
	result.set_anchors_preset(Control.PRESET_CENTER)
	result.offset_left = -260
	result.offset_right = 260
	result.offset_top = -150
	result.offset_bottom = 150
	result.add_theme_stylebox_override("panel", _box(Color(0.08, 0.08, 0.12, 0.96), 16))
	result.visible = false
	root.add_child(result)
	_ui.result = result
	var col := VBoxContainer.new()
	col.alignment = BoxContainer.ALIGNMENT_CENTER
	col.add_theme_constant_override("separation", 18)
	result.add_child(col)
	_ui.result_title = _label("", 40)
	_ui.result_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(_ui.result_title)
	_ui.result_info = _label("", 20)
	_ui.result_info.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(_ui.result_info)
	var buttons := HBoxContainer.new()
	buttons.alignment = BoxContainer.ALIGNMENT_CENTER
	buttons.add_theme_constant_override("separation", 16)
	col.add_child(buttons)
	var retry := Button.new()
	retry.text = "Ulangi stage"
	retry.custom_minimum_size = Vector2(180, 56)
	retry.pressed.connect(_on_retry)
	buttons.add_child(retry)
	_ui.result_next = Button.new()
	_ui.result_next.text = "Stage berikutnya"
	_ui.result_next.custom_minimum_size = Vector2(200, 56)
	_ui.result_next.pressed.connect(_on_next)
	buttons.add_child(_ui.result_next)


func _refresh_ui() -> void:
	_ui.hp_label.text = "Jantung Lumen  %d / %d" % [ceili(tower_hp), roundi(tower_max_hp)]
	_ui.hp_bar.max_value = tower_max_hp
	_ui.hp_bar.value = tower_hp
	_ui.energy_label.text = "Semangat  %d / %d" % [floori(energy), roundi(ENERGY_MAX)]
	_ui.energy_bar.max_value = ENERGY_MAX
	_ui.energy_bar.value = energy
	_ui.speed.text = "Cepat x2" if Engine.time_scale > 1.5 else "Normal x1"

	var total: int = stage.waves.size()
	if _wave_active:
		_ui.wave.text = "Gelombang %d / %d" % [_wave_index + 1, total]
	elif not is_over:
		_ui.wave.text = "Gelombang %d dalam %d..." % [_wave_index + 2, ceili(_break_timer)]

	if selected_hero != "":
		_ui.hint.text = "Ketuk petak kosong di grid untuk menaruh %s." % hero_defs[selected_hero].name
	elif placed.is_empty():
		_ui.hint.text = "Pilih kartu hero, lalu taruh di grid depan benteng."
	else:
		_ui.hint.text = "Meteran penuh? Ketuk kartu hero untuk ultimate."

	for hero_id in HERO_ORDER:
		var card: Button = _cards[hero_id]
		var data: Dictionary = hero_defs[hero_id]
		var base := Color(data.color)
		if placed.has(hero_id):
			var h: Hero = placed[hero_id]
			var full := h.is_ultimate_ready()
			card.text = "%s\n%s\n%s" % [data.name, data.ultimate_name, "SIAP!" if full else "%d%%" % roundi(h.charge * 100.0)]
			card.disabled = not full or is_over
			_style_card(card, base if full else base.darkened(0.6), full)
		else:
			var affordable: bool = energy >= data.cost
			card.text = "%s\n%s\nSemangat %d" % [data.name, data.role, data.cost]
			card.disabled = not affordable or is_over
			_style_card(card, base.darkened(0.15 if affordable else 0.6), selected_hero == hero_id)


# --- Fungsi kecil pembantu UI ---

func _label(text: String, font_size: int) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", font_size)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


func _bar(color: Color) -> ProgressBar:
	var b := ProgressBar.new()
	b.custom_minimum_size = Vector2(280, 16)
	b.show_percentage = false
	b.add_theme_stylebox_override("background", _box(Color(0, 0, 0, 0.5), 4))
	b.add_theme_stylebox_override("fill", _box(color, 4))
	return b


func _box(color: Color, radius: int) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = color
	s.set_corner_radius_all(radius)
	s.content_margin_left = 12
	s.content_margin_right = 12
	s.content_margin_top = 8
	s.content_margin_bottom = 8
	return s


func _style_card(card: Button, color: Color, highlight: bool) -> void:
	# Hanya buat gaya baru kalau warnanya berubah (fungsi ini dipanggil tiap frame).
	var key: Array = [color, highlight]
	if card.get_meta("style_key", []) == key:
		return
	card.set_meta("style_key", key)
	var s := _box(color, 10)
	if highlight:
		s.border_color = Color(1, 1, 0.7)
		s.set_border_width_all(4)
	for state in ["normal", "hover", "pressed", "disabled", "focus"]:
		card.add_theme_stylebox_override(state, s)
	card.add_theme_color_override("font_disabled_color", Color(1, 1, 1, 0.6))
