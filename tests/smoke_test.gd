extends Node
## Tes otomatis sederhana: memainkan setiap stage tanpa layar, menaruh
## 3 hero, memakai ultimate saat siap, lalu mencetak hasilnya.
## Jalankan: godot --headless res://tests/smoke_test.tscn

var _stage := 1
var _battle: Battle
var _time := 0.0
var _failed := false


func _ready() -> void:
	Engine.time_scale = 8.0
	Engine.physics_ticks_per_second = 60
	_start_stage()


func _start_stage() -> void:
	Game.current_stage = _stage
	_time = 0.0
	_battle = load("res://scenes/battle.tscn").instantiate()
	add_child(_battle)


func _check(ok: bool, label: String) -> void:
	print(("OK   " if ok else "GAGAL ") + label)
	if not ok:
		_failed = true


func _process(delta: float) -> void:
	_time += delta
	var b := _battle
	# Taruh hero kalau Semangat cukup.
	var spots := {"kael": Vector2i(0, 2), "bram": Vector2i(-1, 1), "pipa": Vector2i(1, 3)}
	for id in ["kael", "bram", "pipa"]:
		if not b.placed.has(id) and b.energy >= b.hero_defs[id].cost:
			b._on_card_pressed(id)
			b._place_hero(id, spots[id])
		elif b.placed.has(id) and b.placed[id].is_ultimate_ready():
			b._on_card_pressed(id)
	# Tes memindah hero: Kael ke atas tembok, lalu bertukar dengan Bram.
	if b.placed.has("kael") and b.placed.has("bram") and not b.has_meta("moved") and b.energy >= 2:
		b.set_meta("moved", true)
		var kael: Hero = b.placed.kael
		var bram: Hero = b.placed.bram
		b.move_hero(kael, Vector2i(-1, 2))
		_check(kael.col == -1 and kael.lane == 2 and b.grid[Vector2i(-1, 2)] == kael and not b.grid.has(Vector2i(0, 2)), "pindah ke tembok")
		b.move_hero(kael, Vector2i(-1, 1))
		_check(b.grid[Vector2i(-1, 1)] == kael and b.grid[Vector2i(-1, 2)] == bram and bram.lane == 2, "tukar posisi")
		_check(b.cell_at(b.cell_center(Vector2i(-1, 4))) == Vector2i(-1, 4) and b.cell_at(Vector2(700, 300)) == null, "deteksi petak")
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
