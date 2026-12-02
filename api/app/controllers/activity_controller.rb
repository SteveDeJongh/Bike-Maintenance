class ActivityController < ApplicationController
  # GET /activity
  def index
    result = Activity::Feed.call(
      current_user,
      kinds: Array(params[:kinds]),
      bike_id: params[:bike_id],
      from: params[:from],
      to: params[:to],
      tz: params[:tz],
      q: params[:q],
      component_id: params[:component_id],
      order: params[:order],
      sort: params[:sort],
      cursor: params[:cursor],
      page: params[:page],
      per_page: params[:per_page],
      before: params[:before],
    )

    render json: { items: result.items, meta: result.meta, next_cursor: result.next_cursor, rides_only: result.rides_only }
  rescue Activity::Feed::InvalidSortError => e
    render json: { base: [ e.message ] }, status: :unprocessable_content
  end

  # GET /activity/chart -- the Activity page's chart (Activity::Chart): the
  # feed's filter params plus bucket and split.
  def chart
    render json: Activity::Chart.call(
      current_user,
      bike_id: params[:bike_id],
      component_id: params[:component_id],
      q: params[:q],
      from: params[:from],
      to: params[:to],
      tz: params[:tz],
      bucket: params[:bucket],
      split: params[:split],
    )
  rescue Activity::Chart::InvalidParams => e
    render json: { base: [ e.message ] }, status: :unprocessable_content
  end
end
