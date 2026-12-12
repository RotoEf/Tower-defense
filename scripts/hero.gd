class_name Hero
extends Node2D
## Satu hero di grid. Menyerang otomatis musuh dalam jangkauan.
## Setiap serangan mengisi meteran ultimate. Saat penuh, pemain bisa
## mengetuk kartu hero di bawah layar untuk memakai ultimate.

signal charge_changed(hero: Hero)

var battle: Battle
var id := ""
var data: Dictionary
var lane := 0
var col := 0
var color := Color.WHITE
var charge := 0.0  # 0.0 sampai 1.0

var _cooldown := 0.4
var _swing := 0.0
var _recoil := 0.0


func setup(hero_id: String, hero_data: Dictionary, lane_index: int, col_index: int, battle_ref: Battle) -> void:
	id = hero_id
	data = hero_data
	lane = lane_index
	col = col_index
	battle = battle_ref
	color = Color(data.color)


func _process(delta: float) -> void:
	if battle.is_over:
		return
	_swing = maxf(0.0, _swing - delta)
	_recoil = maxf(0.0, _recoil - delta)

	# Skill Kael "Sumpah Perisai": monster di depannya melambat.
	if data.has("slow"):
		for m in battle.monsters:
			if m.lane == lane and absf(m.position.x - position.x) <= data.range:
				m.apply_slow(data.slow, 0.2)

	_cooldown -= delta
	if _cooldown <= 0.0:
		var target: Monster = battle.find_target(self)
		if target:
			_attack(target)
			_cooldown = data.attack_interval
	queue_redraw()


func is_ultimate_ready() -> bool:
	return charge >= 1.0


func _attack(target: Monster) -> void:
	match data.attack:
		"melee":
			_swing = 0.18
			target.take_damage(data.damage)
		"bullet":
			_recoil = 0.12
			battle.spawn_projectile(position + Vector2(30, 0), target, data.damage, 0.0, 1100.0, Color(1, 0.9, 0.4), false)
		"bomb":
			_recoil = 0.15
			battle.spawn_projectile(position + Vector2(20, -10), target, data.damage, data.splash, 520.0, Color(0.2, 0.2, 0.2), true)
	charge = minf(1.0, charge + 1.0 / data.ultimate_charge)
	charge_changed.emit(self)


## Dipanggil saat pemain mengetuk kartu hero dan meteran sudah penuh.
func use_ultimate() -> void:
	if not is_ultimate_ready():
		return
	charge = 0.0
	charge_changed.emit(self)
	battle.show_banner(data.ultimate_name + "!", color)
	match id:
		"kael":
			# Pedang Fajar: gelombang cahaya menyapu seluruh baris Kael.
			battle.spawn_effect("beam", Vector2(position.x, position.y), Color(1, 0.9, 0.5), 0.0)
			for m in battle.monsters.duplicate():
				if m.lane == lane and m.position.x >= position.x - 60.0:
					m.take_damage(data.ultimate_damage)
		"bram":
			# Tembakan Terakhir: satu peluru raksasa ke musuh dengan HP tertinggi.
			var best: Monster = null
			for m in battle.monsters:
				if best == null or m.hp > best.hp:
					best = m
			if best:
				battle.spawn_effect("explosion", best.position, Color(1, 0.85, 0.3), 70.0)
				best.take_damage(data.ultimate_damage)
		"pipa":
			# Tong Mesiu Raksasa: ledakan besar di tengah medan.
			var center: Vector2 = battle.field_center()
			battle.spawn_effect("explosion", center, Color(1, 0.5, 0.15), data.ultimate_radius)
			battle.damage_area(center, data.ultimate_radius, data.ultimate_damage)
			battle.shake(10.0)


func _draw() -> void:
	var offset := Vector2(-_recoil * 40.0, 0)
	var box := Rect2(offset + Vector2(-28, -28), Vector2(56, 56))
	draw_rect(box, color)
	draw_rect(box, Color(0, 0, 0, 0.5), false, 3.0)
	var font := ThemeDB.fallback_font
	draw_string(font, offset + Vector2(-28, 12), data.name.substr(0, 1), HORIZONTAL_ALIGNMENT_CENTER, 56, 32, Color.WHITE)
	# Meteran ultimate kecil di bawah hero.
	draw_rect(Rect2(-28, 32, 56, 6), Color(0, 0, 0, 0.6))
	draw_rect(Rect2(-28, 32, 56 * charge, 6), Color(1, 0.85, 0.2) if charge >= 1.0 else Color(0.5, 0.8, 1.0))
	if _swing > 0.0:
		# Kilatan tebasan pedang.
		var t := 1.0 - _swing / 0.18
		draw_arc(Vector2(20, 0), 50, -1.2 + t, 1.2 + t * 0.2, 12, Color(1, 1, 1, 0.9), 5.0)
