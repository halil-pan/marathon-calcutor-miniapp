package main

import (
	"fmt"

	"github.com/nsgo-dev/nsgo"
	"github.com/nsgo-dev/nsgo/base"
	"github.com/nsgo-dev/nsgo/core"
)

func main() { nsgo.Run(Root, nsgo.WindowSize(390, 760)) }

var distances = []string{"5 公里", "10 公里", "半马 (21.0975 公里)", "全马 (42.195 公里)", "自定义"}

var border = core.RGB(0xd2d6dc)
var ink = core.RGB(0x1e232a)

// Root deliberately exercises only the lightweight controls needed by step 1.
// The sample splits are fixed fixtures, not the step 2 calculation engine.
func Root(cx *core.Scope) core.Node {
	selected, pending := core.NewSignal(cx, 3), core.NewSignal(cx, 3)
	open := core.NewSignal(cx, false)
	custom := core.NewSignal(cx, "42.195")
	target := [3]*core.Signal[string]{core.NewSignal(cx, "04"), core.NewSignal(cx, "13"), core.NewSignal(cx, "10")}
	start := [3]*core.Signal[string]{core.NewSignal(cx, "08"), core.NewSignal(cx, "00"), core.NewSignal(cx, "00")}
	distanceLabel := func() string {
		if selected.Get() == 4 {
			return "自定义：" + custom.Get() + " 公里"
		}
		return distances[selected.Get()]
	}
	var choices []core.Node
	for i, label := range distances {
		choices = append(choices, base.Button{
			TestID: fmt.Sprintf("distance-%d", i), Label: label,
			OnPress: func(core.PressEvent) { pending.Set(i) },
			Style:   controlStyle(),
			Children: []core.Node{core.Text{ContentFunc: func() string {
				if pending.Get() == i {
					return "● " + label
				}
				return "○ " + label
			}}},
		})
	}
	choices = append(choices, core.View{Style: core.Style{Direction: core.Row, Gap: 12}, Children: []core.Node{
		button("取消", "distance-cancel", func() { open.Set(false) }),
		button("确定", "distance-confirm", func() { selected.Set(pending.Get()); open.Set(false) }),
	}})

	var rows []core.Node
	rows = append(rows, tableRow("split-header", "公里数", "累计用时", "完成时间"))
	for km := 1; km <= 42; km++ {
		rows = append(rows, tableRow(fmt.Sprintf("split-%d", km), fmt.Sprintf("%d 公里", km),
			fmt.Sprintf("%02d:%02d:00", km/10, km%10*6), fmt.Sprintf("%02d:%02d:00", 8+km/10, km%10*6)))
	}
	rows = append(rows, tableRow("split-last", "42.195 公里", "04:13:10", "12:13:10"))
	return core.View{Style: core.Style{Width: core.Pct(100), Height: core.Pct(100), Color: ink, Background: core.RGB(0xffffff)}, Children: []core.Node{
		core.Scroll{TestID: "page-scroll", Style: core.Style{FlexGrow: 1, FlexShrink: 1}, Children: []core.Node{
			core.View{Style: core.Style{Padding: core.All(16), Gap: 14}, Children: []core.Node{
				core.Text{Content: "马拉松配速计算器", Style: core.Style{FontSize: 22}},
				core.Text{Content: "基础交互验证页 · 下方配速和分段为固定样例", Style: core.Style{FontSize: 13}},
				section("距离", base.Button{TestID: "distance-open", Label: "选择距离", Style: controlStyle(),
					OnPress:  func(core.PressEvent) { pending.Set(selected.Get()); cx.DismissKeyboard(); open.Set(true) },
					Children: []core.Node{core.Text{TestID: "distance-value", ContentFunc: distanceLabel}}}),
				core.Show{When: func() bool { return selected.Get() == 4 }, Then: func(*core.Scope) core.Node {
					return numberField("custom-distance", "自定义距离（公里）", custom, core.KeyboardDecimal, 12, open.Get)
				}},
				section("目标时间", timeFields("target", "目标", target, open.Get)),
				section("开始时间", timeFields("start", "开始", start, open.Get)),
				button("收起键盘", "keyboard-dismiss", cx.DismissKeyboard),
				core.Text{TestID: "input-echo", ContentFunc: func() string {
					return fmt.Sprintf("当前输入：%s；目标 %s:%s:%s；开始 %s:%s:%s", distanceLabel(),
						target[0].Get(), target[1].Get(), target[2].Get(), start[0].Get(), start[1].Get(), start[2].Get())
				}, Style: core.Style{FontSize: 13}},
				section("建议配速（固定样例）", core.Text{Content: "06:00 / 公里", Style: core.Style{FontSize: 24}}),
				section("每公里累计用时 / 完成时间（固定样例）", core.View{Children: rows}),
			}},
		}},
		base.Dialog{TestID: "distance-dialog", Label: "选择距离", Open: open.Get,
			OnOpenChange:  func(v bool, _ base.Reason) { open.Set(v) },
			BackdropStyle: core.Style{Background: core.RGBA(0x000000, 0.35)},
			PopupStyle:    core.Style{Width: core.Pct(88), MaxWidth: core.Pt(360), Padding: core.All(16), Gap: 12, Background: core.RGB(0xffffff)},
			Children:      append([]core.Node{core.Text{Content: "选择距离", Style: core.Style{FontSize: 20}}}, choices...)},
	}}
}

func controlStyle() core.Style {
	return core.Style{MinHeight: core.Pt(44), Padding: core.All(10), BorderWidth: 1, BorderColor: border, CornerRadius: 4, FontSize: 16}
}

func button(label, id string, onPress func()) core.Node {
	return base.Button{Label: label, TestID: id, Style: controlStyle(), OnPress: func(core.PressEvent) { onPress() }, Children: []core.Node{core.Text{Content: label}}}
}

func section(label string, child core.Node) core.Node {
	return core.View{Style: core.Style{Gap: 6}, Children: []core.Node{core.Text{Content: label, Style: core.Style{FontSize: 16}}, child}}
}

// WeChat's native input text can draw above a modal. Keep its value and geometry
// in a text view while the dialog is open, and restore the input on dismissal.
func numberField(id, label string, value *core.Signal[string], keyboard core.KeyboardType, maxLength int, obscured func() bool) core.Node {
	return core.Show{When: func() bool { return !obscured() }, Then: func(*core.Scope) core.Node {
		return base.Input{TestID: id, Label: label, Value: value.Get, OnChange: value.Set,
			KeyboardType: keyboard, MaxLength: maxLength, Style: controlStyle()}
	}, Else: func(*core.Scope) core.Node {
		return core.Text{TestID: id + "-display", ContentFunc: value.Get, Style: controlStyle()}
	}}
}

func timeFields(prefix, label string, values [3]*core.Signal[string], obscured func() bool) core.Node {
	var children []core.Node
	for i, unit := range []string{"时", "分", "秒"} {
		children = append(children, core.View{Style: core.Style{FlexGrow: 1, FlexBasis: core.Pt(0), Gap: 4}, Children: []core.Node{
			numberField(fmt.Sprintf("%s-%d", prefix, i), label+unit, values[i], core.KeyboardNumber, 2, obscured),
			core.Text{Content: unit, Style: core.Style{FontSize: 13}},
		}})
	}
	return core.View{Style: core.Style{Direction: core.Row, Gap: 8}, Children: children}
}

func tableRow(id, km, elapsed, arrival string) core.Node {
	var children []core.Node
	for _, value := range []string{km, elapsed, arrival} {
		children = append(children, core.Text{Content: value, Style: core.Style{FlexGrow: 1, FlexBasis: core.Pt(0), FontSize: 13}})
	}
	return core.View{TestID: id, Style: core.Style{Direction: core.Row, MinHeight: core.Pt(38), AlignItems: core.AlignCenter, Borders: core.Edges{Bottom: 1}, BorderColor: border}, Children: children}
}
