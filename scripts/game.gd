extends Node
## Autoload "Game": data yang tetap ada walaupun scene dimuat ulang.
## Bisa dipanggil dari skrip mana pun dengan nama Game, misalnya Game.current_stage.

const STAGE_COUNT := 3

## Stage yang sedang dimainkan (mulai dari 1).
var current_stage := 1


## Membaca file JSON di folder data dan mengembalikan isinya (Dictionary/Array).
func load_data(path: String) -> Variant:
	var json := load(path) as JSON
	if json == null:
		push_error("Gagal membaca data: " + path)
		return {}
	return json.data
