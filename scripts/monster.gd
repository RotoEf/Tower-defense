class_name Monster
extends Node2D
## Satu monster. Berjalan dari kanan ke kiri di satu baris (lane).
## Kalau sampai di dinding, monster berhenti dan memukul benteng.

signal died(monster: Monster)

var battle: Battle
var data: Dictionary
var lane := 0
var max_hp := 1.0
var hp := 1.0
var speed := 50.0
var size := 16.0
var color := Color.WHITE
var is_dead := false

var _slow_amount := 0.0
var _slow_timer := 0.0
var _attack_cooldown := 0.0
var _flash := 0.0
var _bob := 0.0


func setup(monster_data: Dictionary, lane_index: int, battle_ref: Battle) -> void:
	data = monster_data
	lane = lane_index
	battle = battle_ref
	max_hp = data.hp
	hp = max_hp
	speed = data.speed
	size = data.size
	color = Color(data.color)
	_bob = randf() * TAU


func _process(delta: float) -> void:
	if battle.is_over or is_dead:
		return
	_flash = maxf(0.0, _flash - delta)
	_slow_timer -= delta
	if _slow_timer <= 0.0:
		_slow_amount = 0.0

	var stop_x: float = battle.WALL_X + size
	if position.x > stop_x:
		# Masih berjalan menuju dinding.
		position.x = maxf(stop_x, position.x - speed * (1.0 - _slow_amount) * delta)
		_bob += delta * 10.0
	else:
		# Sudah di dinding: pukul benteng setiap beberapa detik.
		_attack_cooldown -= delta
		if _attack_cooldown <= 0.0:
			_attack_cooldown = data.attack_interval
			battle.damage_tower(data.wall_damage)
			_bob = 0.0
	queue_redraw()


## Memperlambat monster. amount 0.2 = 20% lebih lambat.
func apply_slow(amount: float, duration: float) -> void:
	_slow_amount = maxf(_slow_amount, amount)
	_slow_timer = maxf(_slow_timer, duration)


func take_damage(amount: float) -> void:
	if is_dead:
		return
	hp -= amount
	_flash = 0.12
	battle.spawn_text(position + Vector2(0, -size - 14), str(roundi(amount)), Color(1, 0.95, 0.6))
	if hp <= 0.0:
		is_dead = true
		died.emit(self)
		queue_free()


func _draw() -> void:
	var body_color := Color.WHITE if _flash > 0.0 else color
	if _slow_amount > 0.0 and _flash <= 0.0:
		body_color = body_color.lerp(Color(0.6, 0.85, 1.0), 0.35)
	var hop := absf(sin(_bob)) * 4.0
	var center := Vector2(0, -hop)
	if data.get("shape", "circle") == "circle":
		draw_circle(center, size, body_color)
		draw_circle(center + Vector2(-size * 0.45, -size * 0.25), size * 0.18, Color.BLACK)
	else:
		draw_rect(Rect2(center - Vector2(size, size), Vector2(size, size) * 2.0), body_color)
		draw_rect(Rect2(center + Vector2(-size * 0.7, -size * 0.5), Vector2(size * 0.35, size * 0.3)), Color.BLACK)
	# Bar HP kecil di atas kepala.
	var w := size * 2.0
	var top := -size - 10.0
	draw_rect(Rect2(-w / 2.0, top, w, 5), Color(0, 0, 0, 0.6))
	draw_rect(Rect2(-w / 2.0, top, w * clampf(hp / max_hp, 0.0, 1.0), 5), Color(0.9, 0.25, 0.25))
