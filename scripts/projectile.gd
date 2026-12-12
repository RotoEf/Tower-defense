class_name Projectile
extends Node2D
## Peluru atau bom yang terbang ke target.
## Bom (arc = true) terbang melengkung dan meledak di area (splash).

var battle: Battle
var target: Monster
var damage := 10.0
var splash := 0.0
var speed := 800.0
var color := Color.WHITE
var arc := false

var _start := Vector2.ZERO
var _end := Vector2.ZERO
var _travelled := 0.0


func setup(from: Vector2, to: Monster, dmg: float, splash_radius: float, move_speed: float, col: Color, arcing: bool, battle_ref: Battle) -> void:
	battle = battle_ref
	target = to
	damage = dmg
	splash = splash_radius
	speed = move_speed
	color = col
	arc = arcing
	_start = from
	_end = to.position
	position = from


func _process(delta: float) -> void:
	if battle.is_over:
		queue_free()
		return
	# Ikuti target selama masih hidup.
	if is_instance_valid(target) and not target.is_dead:
		_end = target.position
	_travelled += speed * delta
	var total := maxf(1.0, _start.distance_to(_end))
	var t := clampf(_travelled / total, 0.0, 1.0)
	position = _start.lerp(_end, t)
	if arc:
		position.y -= sin(t * PI) * minf(160.0, total * 0.35)
	if t >= 1.0:
		_hit()
	queue_redraw()


func _hit() -> void:
	if splash > 0.0:
		battle.spawn_effect("explosion", _end, Color(1, 0.6, 0.2), splash)
		battle.damage_area(_end, splash, damage)
	elif is_instance_valid(target) and not target.is_dead:
		target.take_damage(damage)
	queue_free()


func _draw() -> void:
	if arc:
		draw_circle(Vector2.ZERO, 9, color)
		draw_circle(Vector2(4, -8), 3, Color(1, 0.6, 0.1))
	else:
		draw_line(Vector2(-14, 0), Vector2(4, 0), color, 4.0)
