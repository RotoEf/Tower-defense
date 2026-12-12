class_name Effect
extends Node2D
## Efek visual sederhana yang hilang sendiri: ledakan, sinar, dan angka melayang.

var kind := "explosion"
var color := Color.WHITE
var radius := 50.0
var text := ""
var duration := 0.4
var _age := 0.0


func _process(delta: float) -> void:
	_age += delta
	if kind == "text":
		position.y -= 40.0 * delta
	if _age >= duration:
		queue_free()
	queue_redraw()


func _draw() -> void:
	var t := clampf(_age / duration, 0.0, 1.0)
	var c := color
	c.a = 1.0 - t
	match kind:
		"explosion":
			draw_circle(Vector2.ZERO, radius * (0.4 + 0.6 * t), c)
		"beam":
			draw_rect(Rect2(0, -40 * (1.0 - t), 2000, 80 * (1.0 - t)), c)
		"text":
			draw_string(ThemeDB.fallback_font, Vector2(-40, 0), text, HORIZONTAL_ALIGNMENT_CENTER, 80, 22, c)
