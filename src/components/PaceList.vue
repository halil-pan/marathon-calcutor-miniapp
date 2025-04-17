<template>
  <view class="pace-list" v-if="paceList.length > 0">
    <text class="label">每公里累计用时:</text>
    <view class="list-container">
      <view class="list-header">
        <text class="km-header">公里数</text>
        <text class="time-header">累计用时</text>
        <text class="finish-header">完成时间</text>
      </view>
      <view class="list-item" v-for="(item, index) in paceList" :key="index">
        <text class="km">{{ item.km }}公里</text>
        <text class="time">{{ item.time }}</text>
        <text class="finish">{{ item.finishTime || '-' }}</text>
      </view>
    </view>
  </view>
</template>

<script setup>
const props = defineProps({
  paceList: Array
});
</script>

<style>
.pace-list {
  margin: 30px 0;
}
.label {
  display: block;
  margin-bottom: 8px;
  font-size: 24px;
}
.list-container {
  background-color: rgba(255,255,255,0.05);
  border-radius: 8px;
  padding: 10px;
}
.list-header {
  display: flex;
  padding: 10px 0;
  border-bottom: 1px solid #444;
  margin-bottom: 10px;
}
.list-item {
  display: flex;
  padding: 8px 0;
}
.km-header, .km {
  width: 34%;
}
.time-header, .time {
  width: 33%;
  text-align: center;
}
.finish-header, .finish {
  width: 33%;
  text-align: right;
}
</style>