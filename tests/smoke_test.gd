extends Node
## Tes otomatis sederhana: memainkan setiap stage tanpa layar, menaruh
## 3 hero, memakai ultimate saat siap, lalu mencetak hasilnya.
## Jalankan: godot --headless res://tests/smoke_test.tscn

var _stage := 1
var _battle: Battle
var _time := 0.0
var _failed := false


func _ready() -> void:
	Engine.time_scale = 4.0
	Engine.physics_ticks_per_second = 60
	_start_stage()


func _start_stage() -> void:
	Game.current_stage = _stage
	_time = 0.0
	_battle = load("res://scenes/battle.tscn").instantiate()
	add_child(_battle)


func _process(delta: float) -> void:
	_time += delta
	var b := _battle
	# Taruh hero kalau Semangat cukup.
	var spots := {"kael": Vector2i(0, 2), "bram": Vector2i(2, 1), "pipa": Vector2i(1, 3)}
	for id in ["kael", "bram", "pipa"]:
		if not b.placed.has(id) and b.energy >= b.hero_defs[id].cost:
			b._on_card_pressed(id)
			b._place_hero(id, spots[id])
		elif b.placed.has(id) and b.placed[id].is_ultimate_ready():
			b._on_card_pressed(id)
	if b.is_over:
		var won: bool = b._ui.result_title.text.begins_with("Menang")
		print("Stage %d: %s | HP %d/%d | waktu %.0f dtk | %s" % [_stage, "MENANG" if won else "KALAH", b.tower_hp, b.tower_max_hp, _time, b._ui.result_info.text.replace("\n", " / ")])
		b.queue_free()
		_stage += 1
		if _stage > Game.STAGE_COUNT:
			get_tree().quit(1 if _failed else 0)
		else:
			_start_stage()
	elif _time > 600.0:
		print("Stage %d: TIDAK SELESAI dalam 600 detik" % _stage)
		_failed = true
		get_tree().quit(1)
