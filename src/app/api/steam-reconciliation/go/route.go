package route

import (
	"cmp"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"slices"
	"sync"
)

const (
	defaultScenario   = "initial"
	smallSnapshotSize = 4
	largeSnapshotSize = 10000
)

type snapshotRow struct {
	gameID     string
	priceCents int
}

type snapshotPair struct {
	source []snapshotRow
	target []snapshotRow
}

type duplicateIssue struct {
	Side   string `json:"side"`
	GameID string `json:"gameId"`
	Count  int    `json:"count"`
}

type completeResponse struct {
	Status     string           `json:"status"`
	SourceRows int              `json:"sourceRows"`
	TargetRows int              `json:"targetRows"`
	Matching   int              `json:"matching"`
	Changed    int              `json:"changed"`
	SourceOnly int              `json:"sourceOnly"`
	TargetOnly int              `json:"targetOnly"`
	Duplicates []duplicateIssue `json:"duplicates"`
}

type blockedResponse struct {
	Status     string           `json:"status"`
	SourceRows int              `json:"sourceRows"`
	TargetRows int              `json:"targetRows"`
	Duplicates []duplicateIssue `json:"duplicates"`
}

type errorResponse struct {
	Error string `json:"error"`
}

var baseSourceRows = []snapshotRow{
	{gameID: "orbit-relay", priceCents: 1299},
	{gameID: "riverline", priceCents: 1599},
	{gameID: "signal-vale", priceCents: 0},
	{gameID: "tide-atlas", priceCents: 2199},
}

var smallScenarios = map[string]snapshotPair{
	"initial": {
		source: baseSourceRows,
		target: []snapshotRow{
			{gameID: "mosaic-run", priceCents: 499},
			{gameID: "orbit-relay", priceCents: 1299},
			{gameID: "riverline", priceCents: 1499},
			{gameID: "signal-vale", priceCents: 0},
		},
	},
	"replay": {
		source: baseSourceRows,
		target: []snapshotRow{
			{gameID: "signal-vale", priceCents: 0},
			{gameID: "tide-atlas", priceCents: 2199},
			{gameID: "riverline", priceCents: 1599},
			{gameID: "orbit-relay", priceCents: 1299},
		},
	},
	"duplicates": {
		source: []snapshotRow{
			{gameID: "orbit-relay", priceCents: 1299},
			{gameID: "riverline", priceCents: 1599},
			{gameID: "riverline", priceCents: 1699},
			{gameID: "signal-vale", priceCents: 0},
		},
		target: []snapshotRow{
			{gameID: "orbit-relay", priceCents: 1299},
			{gameID: "orbit-relay", priceCents: 1399},
			{gameID: "riverline", priceCents: 1599},
			{gameID: "signal-vale", priceCents: 0},
		},
	},
}

var (
	largeScenariosOnce sync.Once
	largeScenarios     map[string]snapshotPair
)

func initLargeScenarios() {
	extraCount := largeSnapshotSize - smallSnapshotSize
	syntheticSource := make([]snapshotRow, extraCount)
	syntheticTarget := make([]snapshotRow, extraCount)

	for i := 0; i < extraCount; i++ {
		index := i + 1
		priceCents := 0
		if index%10 != 0 {
			priceCents = ((index * 37) % 6900) + 99
		}
		row := snapshotRow{
			gameID:     fmt.Sprintf("catalog-%05d", index),
			priceCents: priceCents,
		}
		syntheticSource[i] = row
		syntheticTarget[extraCount-1-i] = row
	}

	largeScenarios = make(map[string]snapshotPair, len(smallScenarios))
	for key, base := range smallScenarios {
		src := make([]snapshotRow, 0, len(base.source)+extraCount)
		src = append(src, base.source...)
		src = append(src, syntheticSource...)

		tgt := make([]snapshotRow, 0, len(base.target)+extraCount)
		tgt = append(tgt, base.target...)
		tgt = append(tgt, syntheticTarget...)

		largeScenarios[key] = snapshotPair{source: src, target: tgt}
	}
}

func getSnapshotPair(scenario string, size int) snapshotPair {
	if size == smallSnapshotSize {
		return smallScenarios[scenario]
	}
	largeScenariosOnce.Do(initLargeScenarios)
	return largeScenarios[scenario]
}

func parseScenario(query url.Values) (string, bool) {
	values, exists := query["scenario"]
	if !exists || len(values) == 0 {
		return defaultScenario, true
	}
	if len(values) > 1 {
		return "", false
	}
	switch values[0] {
	case "initial", "replay", "duplicates":
		return values[0], true
	default:
		return "", false
	}
}

func parseSize(query url.Values) (int, string) {
	values, exists := query["size"]
	if !exists || len(values) == 0 {
		return smallSnapshotSize, ""
	}
	if len(values) > 1 {
		return 0, "Invalid size parameter. Expected 4 or 10000."
	}
	switch values[0] {
	case "4":
		return smallSnapshotSize, ""
	case "10000":
		if os.Getenv("STEAM_BENCHMARK") != "1" {
			return 0, "size=10000 is disabled unless STEAM_BENCHMARK=1."
		}
		return largeSnapshotSize, ""
	default:
		return 0, "Invalid size parameter. Expected 4 or 10000."
	}
}

func findDuplicates(rows []snapshotRow, side string) []duplicateIssue {
	counts := make(map[string]int, len(rows))
	hasDuplicates := false

	for _, row := range rows {
		nextCount := counts[row.gameID] + 1
		counts[row.gameID] = nextCount
		if nextCount == 2 {
			hasDuplicates = true
		}
	}

	if !hasDuplicates {
		return nil
	}

	issues := make([]duplicateIssue, 0)
	for gameID, count := range counts {
		if count > 1 {
			issues = append(issues, duplicateIssue{
				Side:   side,
				GameID: gameID,
				Count:  count,
			})
		}
	}

	slices.SortFunc(issues, func(a, b duplicateIssue) int {
		return cmp.Compare(a.GameID, b.GameID)
	})
	return issues
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	body, err := json.Marshal(payload)
	if err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(http.StatusInternalServerError)
		_, _ = w.Write([]byte(`{"error":"Failed to encode response."}`))
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_, _ = w.Write(body)
}

func GET(w http.ResponseWriter, r *http.Request) {
	query := r.URL.Query()

	scenario, ok := parseScenario(query)
	if !ok {
		writeJSON(w, http.StatusBadRequest, errorResponse{
			Error: "Invalid scenario parameter. Expected one of: initial, replay, duplicates.",
		})
		return
	}

	size, sizeErr := parseSize(query)
	if sizeErr != "" {
		writeJSON(w, http.StatusBadRequest, errorResponse{
			Error: sizeErr,
		})
		return
	}

	pair := getSnapshotPair(scenario, size)

	sourceDupes := findDuplicates(pair.source, "source")
	targetDupes := findDuplicates(pair.target, "target")
	if len(sourceDupes) > 0 || len(targetDupes) > 0 {
		duplicates := make([]duplicateIssue, 0, len(sourceDupes)+len(targetDupes))
		duplicates = append(duplicates, sourceDupes...)
		duplicates = append(duplicates, targetDupes...)
		writeJSON(w, http.StatusConflict, blockedResponse{
			Status:     "blocked",
			SourceRows: len(pair.source),
			TargetRows: len(pair.target),
			Duplicates: duplicates,
		})
		return
	}

	sourceIndex := make(map[string]int, len(pair.source))
	for _, row := range pair.source {
		sourceIndex[row.gameID] = row.priceCents
	}

	matching := 0
	changed := 0
	targetOnly := 0

	for _, row := range pair.target {
		sourcePrice, found := sourceIndex[row.gameID]
		if !found {
			targetOnly++
		} else if sourcePrice == row.priceCents {
			matching++
		} else {
			changed++
		}
	}

	sourceOnly := len(sourceIndex) - matching - changed

	writeJSON(w, http.StatusOK, completeResponse{
		Status:     "complete",
		SourceRows: len(pair.source),
		TargetRows: len(pair.target),
		Matching:   matching,
		Changed:    changed,
		SourceOnly: sourceOnly,
		TargetOnly: targetOnly,
		Duplicates: []duplicateIssue{},
	})
}
