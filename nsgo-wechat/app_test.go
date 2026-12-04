package main

import (
	"strconv"
	"strings"
	"testing"

	"github.com/nsgo-dev/nsgo/nsgotest"
)

func TestMain(m *testing.M) { nsgotest.Main(m) }

func TestDistanceConfirmAndCancel(t *testing.T) {
	app := nsgotest.Start(t, Root, nsgotest.Size(390, 760))
	app.Press("id:distance-open")
	if app.Exists("id:target-0") || app.Find("id:target-0-display").Text != "04" {
		t.Fatal("modal must replace the native input without losing its value")
	}
	app.Press("id:distance-1")
	app.Press("id:distance-cancel")
	if got := app.Find("id:distance-value").Text; got != distances[3] {
		t.Fatalf("cancel changed the distance: %q", got)
	}
	if got := app.Find("id:target-0").Text; got != "04" {
		t.Fatalf("closing the dialog lost the input: %q", got)
	}
	for i, label := range distances {
		app.Press("id:distance-open")
		app.Press("id:distance-" + strconv.Itoa(i))
		app.Press("id:distance-confirm")
		got := app.Find("id:distance-value").Text
		if !strings.Contains(got, label) {
			t.Fatalf("confirmed distance = %q, want %q", got, label)
		}
		if app.Exists("id:distance-dialog") {
			t.Fatal("dialog stayed open after confirming")
		}
	}
	app.Clear("id:custom-distance")
	app.Type("id:custom-distance", "12.345")
	if got := app.Find("id:distance-value").Text; got != "自定义：12.345 公里" {
		t.Fatalf("custom input did not update: %q", got)
	}
}

func TestTimeFieldsAndInitialValues(t *testing.T) {
	app := nsgotest.Start(t, Root, nsgotest.Size(390, 760))
	if got := app.Find("id:target-0").Text; got != "04" {
		t.Fatalf("initial hour = %q", got)
	}
	for _, edit := range []struct{ id, value string }{
		{"target-0", "01"}, {"target-1", "23"}, {"target-2", "45"},
		{"start-0", "23"}, {"start-1", "59"}, {"start-2", "58"},
	} {
		app.Clear("id:" + edit.id)
		app.Type("id:"+edit.id, edit.value)
	}
	got := app.Find("id:input-echo").Text
	if !strings.Contains(got, "目标 01:23:45；开始 23:59:58") {
		t.Fatalf("time input did not update: %q", got)
	}
}

func TestLastRowCanScrollIntoView(t *testing.T) {
	app := nsgotest.Start(t, Root, nsgotest.Size(320, 568))
	app.ScrollIntoView("id:split-last")
	last := app.Find("id:split-last").WindowFrame()
	if last.Origin.Y < 0 || last.Origin.Y+last.Size.Height > 569 {
		t.Fatalf("last row outside viewport after scrolling: %+v", last)
	}
}
